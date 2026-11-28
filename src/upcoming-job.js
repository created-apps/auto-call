const { renderTemplate } = require("./call-status");

function mentorDisplayName(presence) {
  const mentorEmail = presence.mentor_email?.trim();
  const participant = presence.participants?.find(
    (entry) => entry.email?.toLowerCase() === mentorEmail?.toLowerCase()
  );
  return participant?.display_name?.trim() || mentorEmail;
}

function createUpcomingMeetingJob({
  calendar,
  participantClient,
  users,
  caller,
  callStatus,
  deduper,
  minutesAhead,
  allowedMentorEmails,
  callMessageTemplate,
  logger = console,
  now = () => new Date()
}) {
  return async function checkUpcomingMeetings() {
    const runAt = now();
    const currentMinute = new Date(runAt);
    currentMinute.setSeconds(0, 0);
    const targetMinute = new Date(currentMinute.getTime() + minutesAhead * 60_000);
    const targetMinuteEnd = new Date(targetMinute.getTime() + 60_000);
    const calendarResults = await calendar.listMeetings({
      timeMin: targetMinute,
      timeMax: targetMinuteEnd
    });
    const meetings = calendarResults.filter((meeting) => {
      const startTime = new Date(meeting.startTime).getTime();
      return (
        Number.isFinite(startTime) &&
        startTime >= targetMinute.getTime() &&
        startTime < targetMinuteEnd.getTime()
      );
    });
    const summary = { checked: meetings.length, called: 0, skipped: 0, errors: 0 };

    for (const meeting of meetings) {
      const dedupeKey = `upcoming:${meeting.id || meeting.meetLink}`;
      let contextId;
      try {
        if (deduper.has(dedupeKey)) {
          summary.skipped += 1;
          continue;
        }

        const presence = await participantClient.checkMentorJoined(meeting.meetLink);
        const mentorEmail = presence.mentor_email?.trim();
        if (!mentorEmail) {
          throw new Error("Participant response is missing mentor_email");
        }
        if (!allowedMentorEmails.has(mentorEmail.toLowerCase())) {
          summary.skipped += 1;
          logger.info("Upcoming-class call skipped: mentor is not allowlisted", {
            calendarEventId: meeting.id,
            mentorEmail
          });
          continue;
        }

        const phoneNumber = await users.findPhoneNumberByEmail(mentorEmail);
        if (!phoneNumber) {
          summary.skipped += 1;
          logger.info("Upcoming-class call skipped: mentor not found in users table", {
            calendarEventId: meeting.id,
            mentorEmail
          });
          continue;
        }

        const mentorName = mentorDisplayName(presence);
        contextId = callStatus.registerUpcomingCall({
          calendarEventId: meeting.id,
          mentorName,
          mentorEmail,
          classTitle: meeting.title,
          startTime: meeting.startTime,
          endTime: meeting.endTime,
          meetLink: meeting.meetLink
        });
        const message = renderTemplate(callMessageTemplate, {
          mentor: mentorName,
          mentor_email: mentorEmail,
          class: meeting.title,
          minutes: minutesAhead,
          start_time: meeting.startTime
        });
        const call = await caller.call(phoneNumber, {
          message,
          contextId,
          requireConfirmation: true
        });
        callStatus.attachCallSid(contextId, call.sid);
        deduper.add(dedupeKey);
        summary.called += 1;
        logger.info("Upcoming-class reminder call initiated", {
          calendarEventId: meeting.id,
          callSid: call.sid,
          callStatus: call.status
        });
      } catch (error) {
        if (contextId) callStatus.cancel(contextId);
        summary.errors += 1;
        logger.error("Upcoming meeting processing failed", {
          calendarEventId: meeting.id,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    return summary;
  };
}

module.exports = { createUpcomingMeetingJob, mentorDisplayName };
