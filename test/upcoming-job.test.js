const test = require("node:test");
const assert = require("node:assert/strict");
const { MeetingDeduper } = require("../src/job");
const { createUpcomingMeetingJob } = require("../src/upcoming-job");

test("calls a mentor for a meeting in the configured future minute", async () => {
  const calls = [];
  const contexts = [];
  const meeting = {
    id: "event-1",
    title: "Physics Class",
    meetLink: "https://meet.google.com/abc-defg-hij",
    startTime: "2026-11-28T10:10:00.000Z",
    endTime: "2026-11-28T11:10:00.000Z"
  };
  const job = createUpcomingMeetingJob({
    calendar: { listMeetings: async () => [meeting] },
    participantClient: {
      checkMentorJoined: async () => ({
        mentor_joined: false,
        mentor_email: "mentor@example.com",
        participants: [
          { display_name: "Riya Mentor", email: "mentor@example.com" }
        ]
      })
    },
    users: { findPhoneNumberByEmail: async () => "+919876543210" },
    caller: {
      call: async (phoneNumber, options) => {
        calls.push({ phoneNumber, options });
        return { sid: "CA123", status: "queued" };
      }
    },
    callStatus: {
      registerUpcomingCall: (details) => {
        contexts.push(details);
        return "context-1";
      },
      attachCallSid: (contextId, callSid) => {
        assert.equal(contextId, "context-1");
        assert.equal(callSid, "CA123");
      },
      cancel() {}
    },
    deduper: new MeetingDeduper(60_000),
    minutesAhead: 10,
    allowedMentorEmails: new Set(["mentor@example.com"]),
    callMessageTemplate:
      "Hello {mentor}. Your {class} starts in {minutes} minutes.",
    now: () => new Date("2026-11-28T10:00:00.000Z"),
    logger: { info() {}, error() {} }
  });

  assert.deepEqual(await job(), { checked: 1, called: 1, skipped: 0, errors: 0 });
  assert.deepEqual(calls, [
    {
      phoneNumber: "+919876543210",
      options: {
        message: "Hello Riya Mentor. Your Physics Class starts in 10 minutes.",
        contextId: "context-1",
        requireConfirmation: true
      }
    }
  ]);
  assert.equal(contexts[0].mentorName, "Riya Mentor");
  assert.equal(contexts[0].classTitle, "Physics Class");
});

test("skips a future meeting when the mentor email is not allowlisted", async () => {
  let usersLookup = false;
  let called = false;
  const job = createUpcomingMeetingJob({
    calendar: {
      listMeetings: async () => [
        {
          id: "event-1",
          title: "Physics Class",
          meetLink: "https://meet.google.com/abc-defg-hij",
          startTime: "2026-11-28T10:10:00.000Z"
        }
      ]
    },
    participantClient: {
      checkMentorJoined: async () => ({ mentor_email: "other@example.com" })
    },
    users: {
      findPhoneNumberByEmail: async () => {
        usersLookup = true;
        return "+919876543210";
      }
    },
    caller: { call: async () => { called = true; } },
    callStatus: {
      registerUpcomingCall() { return "context-1"; },
      attachCallSid() {},
      cancel() {}
    },
    deduper: new MeetingDeduper(60_000),
    minutesAhead: 10,
    allowedMentorEmails: new Set(["mentor@example.com"]),
    callMessageTemplate: "Reminder",
    now: () => new Date("2026-11-28T10:00:00.000Z"),
    logger: { info() {}, error() {} }
  });

  assert.deepEqual(await job(), { checked: 1, called: 0, skipped: 1, errors: 0 });
  assert.equal(usersLookup, false);
  assert.equal(called, false);
});

test("skips an allowlisted mentor who is missing from the users table", async () => {
  let called = false;
  const job = createUpcomingMeetingJob({
    calendar: {
      listMeetings: async () => [
        {
          id: "event-1",
          title: "Physics Class",
          meetLink: "https://meet.google.com/abc-defg-hij",
          startTime: "2026-11-28T10:10:00.000Z"
        }
      ]
    },
    participantClient: {
      checkMentorJoined: async () => ({ mentor_email: "mentor@example.com" })
    },
    users: { findPhoneNumberByEmail: async () => null },
    caller: { call: async () => { called = true; } },
    callStatus: {
      registerUpcomingCall() { return "context-1"; },
      attachCallSid() {},
      cancel() {}
    },
    deduper: new MeetingDeduper(60_000),
    minutesAhead: 10,
    allowedMentorEmails: new Set(["mentor@example.com"]),
    callMessageTemplate: "Reminder",
    now: () => new Date("2026-11-28T10:00:00.000Z"),
    logger: { info() {}, error() {} }
  });

  assert.deepEqual(await job(), { checked: 1, called: 0, skipped: 1, errors: 0 });
  assert.equal(called, false);
});

