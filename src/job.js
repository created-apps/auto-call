class MeetingDeduper {
  constructor(ttlMs, clock = () => Date.now()) {
    this.ttlMs = ttlMs;
    this.clock = clock;
    this.calledMeetings = new Map();
  }

  has(key) {
    this.prune();
    return this.calledMeetings.has(key);
  }

  add(key) {
    this.calledMeetings.set(key, this.clock());
  }

  prune() {
    const cutoff = this.clock() - this.ttlMs;
    for (const [key, calledAt] of this.calledMeetings) {
      if (calledAt < cutoff) this.calledMeetings.delete(key);
    }
  }
}

function serializeError(error) {
  return error instanceof Error ? error.message : String(error);
}

function createMeetingCheckJob({
  calendar,
  participantClient,
  users,
  caller,
  deduper,
  callDelayMinutes,
  logger = console,
  now = () => new Date()
}) {
  const pendingMeetings = new Map();

  return async function checkMeetings() {
    const runAt = now();
    const delayMs = callDelayMinutes * 60_000;
    const currentMinute = new Date(runAt);
    currentMinute.setSeconds(0, 0);

    // Pick up only meetings whose calendar start time is in this cron minute.
    const nextMinute = new Date(currentMinute.getTime() + 60_000);
    const calendarResults = await calendar.listMeetings({
      timeMin: currentMinute,
      timeMax: nextMinute
    });
    const startingMeetings = calendarResults.filter((meeting) => {
      const startTime = new Date(meeting.startTime).getTime();
      return (
        Number.isFinite(startTime) &&
        startTime >= currentMinute.getTime() &&
        startTime < nextMinute.getTime()
      );
    });

    let picked = 0;
    for (const meeting of startingMeetings) {
      const pendingKey = meeting.id || meeting.meetLink;
      if (pendingMeetings.has(pendingKey) || deduper.has(pendingKey)) continue;

      const eligibleAt = new Date(meeting.startTime).getTime() + delayMs;
      pendingMeetings.set(pendingKey, { meeting, eligibleAt });
      picked += 1;
      logger.info("Meeting queued", {
        calendarEventId: meeting.id,
        eligibleAt: new Date(eligibleAt).toISOString()
      });
    }

    const dueMeetings = [...pendingMeetings.entries()].filter(
      ([, pending]) => pending.eligibleAt <= runAt.getTime()
    );
    const summary = {
      picked,
      pending: 0,
      checked: dueMeetings.length,
      called: 0,
      skipped: 0,
      errors: 0
    };

    for (const [pendingKey, pending] of dueMeetings) {
      const { meeting } = pending;
      pendingMeetings.delete(pendingKey);
      try {
        const presence = await participantClient.checkMentorJoined(meeting.meetLink);
        const meetingKey = presence.meeting_id || meeting.id || meeting.meetLink;

        if (presence.mentor_joined !== false) {
          summary.skipped += 1;
          continue;
        }
        if (!presence.mentor_email) {
          throw new Error("Participant response is missing mentor_email");
        }
        if (deduper.has(meetingKey)) {
          summary.skipped += 1;
          continue;
        }

        const phoneNumber = await users.findPhoneNumberByEmail(presence.mentor_email);
        if (!phoneNumber) {
          throw new Error(`No phone_number found for mentor ${presence.mentor_email}`);
        }

        const call = await caller.call(phoneNumber);
        deduper.add(meetingKey);
        summary.called += 1;
        logger.info("Mentor call initiated", {
          meetingId: meetingKey,
          callSid: call.sid,
          callStatus: call.status
        });
      } catch (error) {
        summary.errors += 1;
        logger.error("Meeting processing failed", {
          calendarEventId: meeting.id,
          error: serializeError(error)
        });
      }
    }

    summary.pending = pendingMeetings.size;
    return summary;
  };
}

module.exports = { MeetingDeduper, createMeetingCheckJob };

