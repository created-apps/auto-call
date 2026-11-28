const test = require("node:test");
const assert = require("node:assert/strict");
const { createCallStatusService } = require("../src/call-status");

function createHarness() {
  const messages = [];
  const service = createCallStatusService({
    periskope: {
      sendGroupMessage: async (message) => {
        messages.push(message);
        return { unique_id: "message-1" };
      }
    },
    whatsappMessageTemplate:
      "Mentor {mentor} missed {class} at {start_time}. Status: {call_status}",
    timeZone: "Asia/Kolkata",
    contextTtlMs: 60_000,
    logger: { info() {}, error() {} },
    clock: () => new Date("2026-11-28T10:00:00.000Z").getTime()
  });
  const contextId = service.registerUpcomingCall({
    calendarEventId: "event-1",
    mentorName: "Riya Mentor",
    mentorEmail: "mentor@example.com",
    classTitle: "Physics Class",
    startTime: "2026-11-28T10:10:00.000Z",
    meetLink: "https://meet.google.com/abc-defg-hij"
  });
  return { service, contextId, messages };
}

test("sends one WhatsApp fallback when an upcoming call is not answered", async () => {
  const { service, contextId, messages } = createHarness();

  const result = await service.handleStatus({
    contextId,
    callSid: "CA123",
    status: "no-answer"
  });
  await service.handleStatus({ contextId, callSid: "CA123", status: "no-answer" });

  assert.equal(result.fallbackSent, true);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /Riya Mentor/);
  assert.match(messages[0], /Physics Class/);
  assert.match(messages[0], /no-answer/);
});

test("does not send WhatsApp when the mentor presses 1", async () => {
  const { service, contextId, messages } = createHarness();

  await service.handleStatus({ contextId, callSid: "CA123", status: "in-progress" });
  const confirmation = await service.handleConfirmation({
    contextId,
    callSid: "CA123",
    digits: "1"
  });
  const result = await service.handleStatus({
    contextId,
    callSid: "CA123",
    status: "completed"
  });

  assert.equal(result.answered, true);
  assert.equal(confirmation.confirmed, true);
  assert.equal(result.fallbackSent, false);
  assert.deepEqual(messages, []);
});

test("sends WhatsApp when an answered call gets no keypress", async () => {
  const { service, contextId, messages } = createHarness();

  const result = await service.handleConfirmation({
    contextId,
    callSid: "CA123",
    digits: ""
  });

  assert.equal(result.confirmed, false);
  assert.equal(result.fallbackSent, true);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /no-confirmation/);
});

test("treats a completed call without confirmation as missed", async () => {
  const { service, contextId, messages } = createHarness();

  const result = await service.handleStatus({
    contextId,
    callSid: "CA123",
    status: "completed"
  });

  assert.equal(result.confirmed, false);
  assert.equal(result.fallbackSent, true);
  assert.equal(messages.length, 1);
});


