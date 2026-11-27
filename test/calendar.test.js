const test = require("node:test");
const assert = require("node:assert/strict");
const { extractMeetLink } = require("../src/calendar");

test("extractMeetLink reads the Google Calendar hangout link", () => {
  assert.equal(
    extractMeetLink({ hangoutLink: "https://meet.google.com/abc-defg-hij" }),
    "https://meet.google.com/abc-defg-hij"
  );
});

test("extractMeetLink finds a Meet URL in the description", () => {
  assert.equal(
    extractMeetLink({ description: "Join at https://meet.google.com/abc-defg-hij please" }),
    "https://meet.google.com/abc-defg-hij"
  );
});

