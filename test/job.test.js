const test = require("node:test");
const assert = require("node:assert/strict");
const { MeetingDeduper, createMeetingCheckJob } = require("../src/job");

const meeting = {
  id: "calendar-event-1",
  meetLink: "https://meet.google.com/abc-defg-hij",
  startTime: "2026-11-27T10:00:00.000Z"
};

function emptySummary(overrides = {}) {
  return {
    picked: 0,
    pending: 0,
    checked: 0,
    called: 0,
    skipped: 0,
    errors: 0,
    ...overrides
  };
}

test("picks up a meeting at its start minute and calls after eight minutes", async () => {
  const calls = [];
  let currentTime = new Date("2026-11-27T10:00:00.000Z");
  const job = createMeetingCheckJob({
    calendar: { listMeetings: async () => [meeting] },
    participantClient: {
      checkMentorJoined: async () => ({
        mentor_joined: false,
        in_call: false,
        mentor_email: "mentor@example.com",
        meeting_id: "meeting-1"
      })
    },
    users: { findPhoneNumberByEmail: async () => "+919876543210" },
    caller: {
      call: async (phoneNumber) => {
        calls.push(phoneNumber);
        return { sid: "CA123", status: "queued" };
      }
    },
    deduper: new MeetingDeduper(60_000),
    callDelayMinutes: 8,
    now: () => currentTime,
    logger: { info() {}, error() {} }
  });

  assert.deepEqual(await job(), emptySummary({ picked: 1, pending: 1 }));
  assert.deepEqual(calls, []);

  currentTime = new Date("2026-11-27T10:08:00.000Z");
  assert.deepEqual(await job(), emptySummary({ checked: 1, called: 1 }));
  assert.deepEqual(calls, ["+919876543210"]);

  assert.deepEqual(await job(), emptySummary());
  assert.deepEqual(calls, ["+919876543210"]);
});

test("does not call when mentor_joined is true", async () => {
  let called = false;
  let currentTime = new Date("2026-11-27T10:00:00.000Z");
  const job = createMeetingCheckJob({
    calendar: { listMeetings: async () => [meeting] },
    participantClient: {
      checkMentorJoined: async () => ({ mentor_joined: true, in_call: false })
    },
    users: { findPhoneNumberByEmail: async () => null },
    caller: { call: async () => { called = true; } },
    deduper: new MeetingDeduper(60_000),
    callDelayMinutes: 8,
    now: () => currentTime,
    logger: { info() {}, error() {} }
  });

  assert.deepEqual(await job(), emptySummary({ picked: 1, pending: 1 }));
  currentTime = new Date("2026-11-27T10:08:00.000Z");
  assert.deepEqual(await job(), emptySummary({ checked: 1, skipped: 1 }));
  assert.equal(called, false);
});

test("does not call the participant endpoint before eight minutes", async () => {
  let participantChecks = 0;
  let currentTime = new Date("2026-11-27T10:00:00.000Z");
  const job = createMeetingCheckJob({
    calendar: { listMeetings: async () => [meeting] },
    participantClient: {
      checkMentorJoined: async () => {
        participantChecks += 1;
        return { mentor_joined: true, in_call: true };
      }
    },
    users: { findPhoneNumberByEmail: async () => "+919876543210" },
    caller: { call: async () => {} },
    deduper: new MeetingDeduper(60_000),
    callDelayMinutes: 8,
    now: () => currentTime,
    logger: { info() {}, error() {} }
  });

  assert.deepEqual(await job(), emptySummary({ picked: 1, pending: 1 }));
  currentTime = new Date("2026-11-27T10:07:59.000Z");
  assert.deepEqual(await job(), emptySummary({ pending: 1 }));
  assert.equal(participantChecks, 0);
});

test("picks up only meetings in the current calendar start-minute", async () => {
  const currentTime = new Date("2026-11-27T10:00:00.000Z");
  const job = createMeetingCheckJob({
    calendar: {
      listMeetings: async () => [
        { ...meeting, id: "too-old", startTime: "2026-11-27T09:59:00.000Z" },
        meeting,
        { ...meeting, id: "too-new", startTime: "2026-11-27T10:01:00.000Z" }
      ]
    },
    participantClient: {
      checkMentorJoined: async () => {
        throw new Error("should not run during pickup");
      }
    },
    users: { findPhoneNumberByEmail: async () => null },
    caller: { call: async () => {} },
    deduper: new MeetingDeduper(60_000),
    callDelayMinutes: 8,
    now: () => currentTime,
    logger: { info() {}, error() {} }
  });

  assert.deepEqual(await job(), emptySummary({ picked: 1, pending: 1 }));
});
