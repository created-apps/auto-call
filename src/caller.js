const twilio = require("twilio");

function assertE164(phoneNumber) {
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error("The user's phone_number must be in E.164 format (for example, +919876543210)");
  }
}

function createCaller({ accountSid, authToken, from, message, publicBaseUrl }) {
  const client = twilio(accountSid, authToken);

  return {
    async call(phoneNumber, options = {}) {
      assertE164(phoneNumber);

      const response = new twilio.twiml.VoiceResponse();
      response.pause({ length: 2 });
      response.say(
        { voice: "alice", language: "en-US" },
        options.message || message
      );
      response.pause({ length: 1 });

      const callOptions = {
        to: phoneNumber,
        from,
        twiml: response.toString()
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

module.exports = { assertE164, createCaller };

