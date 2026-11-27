const test = require("node:test");
const assert = require("node:assert/strict");
const { createMeetParticipantsClient } = require("../src/meet-participants");

test("posts the Meet link with the recording secret header", async () => {
  let captured;
  const client = createMeetParticipantsClient({
    endpoint: "https://service.example/api/meet-participants/mentor-joined",
    recordingSecret: "recording-secret",
    timeoutMs: 1_000,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return new Response(
        JSON.stringify({
          mentor_joined: true,
          in_call: true,
          mentor_email: "mentor@example.com",
          meeting_id: "meeting-1"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  });

  const result = await client.checkMentorJoined(
    "https://meet.google.com/abc-defg-hij"
  );

  assert.equal(captured.url, "https://service.example/api/meet-participants/mentor-joined");
  assert.equal(captured.options.method, "POST");
  assert.equal(
    captured.options.headers["X-Meet-Recording-Secret"],
    "recording-secret"
  );
  assert.deepEqual(JSON.parse(captured.options.body), {
    meet_link: "https://meet.google.com/abc-defg-hij"
  });
  assert.equal(result.mentor_email, "mentor@example.com");
});
