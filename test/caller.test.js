const test = require("node:test");
const assert = require("node:assert/strict");
const { buildVoiceTwiml } = require("../src/caller");

test("builds a one-digit confirmation gather for upcoming calls", () => {
  const twiml = buildVoiceTwiml({
    message: "Your class starts soon.",
    contextId: "context-1",
    publicBaseUrl: "https://auto-call.example.com",
    confirmationPrompt: "Press 1 to acknowledge this reminder.",
    confirmationTimeoutSeconds: 7,
    requireConfirmation: true
  });

  assert.match(twiml, /<Gather/);
  assert.match(twiml, /numDigits="1"/);
  assert.match(twiml, /timeout="7"/);
  assert.match(twiml, /actionOnEmptyResult="true"/);
  assert.match(twiml, /call-confirmation\?context=context-1/);
  assert.match(twiml, /Press 1 to acknowledge/);
});
