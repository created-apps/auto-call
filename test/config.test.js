const test = require("node:test");
const assert = require("node:assert/strict");
const { loadConfig } = require("../src/config");

test("loads Google Calendar OAuth credentials without a service-account file", () => {
  const config = loadConfig({
    GOOGLE_CALENDAR_ID: "primary",
    GOOGLE_CALENDAR_CLIENT_ID: "client-id",
    GOOGLE_CALENDAR_CLIENT_SECRET: "client-secret",
    GOOGLE_CALENDAR_REFRESH_TOKEN: "refresh-token",
    PUBLIC_BASE_URL: "https://auto-call.example.com",
    UPCOMING_MENTOR_EMAILS: "Mentor@Example.com, second@example.com",
    MEET_PARTICIPANTS_ENDPOINT:
      "https://service.example/api/meet-participants/mentor-joined",
    MEET_RECORDING_SECRET: "recording-secret",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    TWILIO_ACCOUNT_SID: "AC00000000000000000000000000000000",
    TWILIO_AUTH_TOKEN: "auth-token",
    TWILIO_PHONE_NUMBER: "+15551234567",
    PERISKOPE_API_KEY: "periskope-key",
    PERISKOPE_GROUP_ID: "123456789@g.us"
  });

  assert.deepEqual(config.googleAuth, {
    clientId: "client-id",
    clientSecret: "client-secret",
    refreshToken: "refresh-token"
  });
  assert.equal(config.callDelayMinutes, 8);
  assert.equal(config.upcomingCallMinutes, 10);
  assert.equal(config.callConfirmationTimeoutSeconds, 7);
  assert.deepEqual(
    [...config.upcomingMentorEmails],
    ["mentor@example.com", "second@example.com"]
  );
});
