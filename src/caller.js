const twilio = require("twilio");

function assertE164(phoneNumber) {
  if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new Error("The user's phone_number must be in E.164 format (for example, +919876543210)");
  }
}

function createCaller({ accountSid, authToken, from, message }) {
  const client = twilio(accountSid, authToken);

  return {
    async call(phoneNumber) {
      assertE164(phoneNumber);

      const response = new twilio.twiml.VoiceResponse();
      response.pause({ length: 2 });
      response.say({ voice: "alice", language: "en-US" }, message);
      response.pause({ length: 1 });

      const call = await client.calls.create({
        to: phoneNumber,
        from,
        twiml: response.toString()
      });

      return { sid: call.sid, status: call.status };
    }
  };
}

module.exports = { assertE164, createCaller };

