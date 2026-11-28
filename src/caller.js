const twilio = require("twilio");

function assertE164(phoneNumber) {
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error("The user's phone_number must be in E.164 format (for example, +919876543210)");
  }
}

function buildVoiceTwiml({
  message,
  contextId,
  publicBaseUrl,
  confirmationPrompt,
  confirmationTimeoutSeconds,
  requireConfirmation
}) {
  const response = new twilio.twiml.VoiceResponse();
  response.pause({ length: 2 });

  if (requireConfirmation) {
    const confirmationUrl = new URL(
      "/api/twilio/call-confirmation",
      publicBaseUrl
    );
    confirmationUrl.searchParams.set("context", contextId);
    const gather = response.gather({
      input: "dtmf",
      numDigits: 1,
      timeout: confirmationTimeoutSeconds,
      action: confirmationUrl.toString(),
      method: "POST",
      actionOnEmptyResult: true
    });
    gather.say({ voice: "alice", language: "en-US" }, message);
    gather.say(
      { voice: "alice", language: "en-US" },
      confirmationPrompt
    );
    response.hangup();
  } else {
    response.say({ voice: "alice", language: "en-US" }, message);
    response.pause({ length: 1 });
  }

  return response.toString();
}

function createCaller({
  accountSid,
  authToken,
  from,
  message,
  publicBaseUrl,
  confirmationPrompt,
  confirmationTimeoutSeconds
}) {
  const client = twilio(accountSid, authToken);

  return {
    async call(phoneNumber, options = {}) {
      assertE164(phoneNumber);

      const twiml = buildVoiceTwiml({
        message: options.message || message,
        contextId: options.contextId,
        publicBaseUrl,
        confirmationPrompt,
        confirmationTimeoutSeconds,
        requireConfirmation: options.requireConfirmation === true
      });

      const callOptions = {
        to: phoneNumber,
        from,
        twiml
      };

      if (options.contextId) {
        const statusCallback = new URL("/api/twilio/call-status", publicBaseUrl);
        statusCallback.searchParams.set("context", options.contextId);
        callOptions.statusCallback = statusCallback.toString();
        callOptions.statusCallbackMethod = "POST";
        callOptions.statusCallbackEvent = ["answered", "completed"];
      }

      const call = await client.calls.create(callOptions);

      return { sid: call.sid, status: call.status };
    }
  };
}

module.exports = { assertE164, buildVoiceTwiml, createCaller };

