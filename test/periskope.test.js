const test = require("node:test");
const assert = require("node:assert/strict");
const { createPeriskopeClient } = require("../src/periskope");

test("sends a WhatsApp message to the configured Periskope group", async () => {
  let captured;
  const client = createPeriskopeClient({
    apiUrl: "https://api.periskope.app/v1/message/send",
    apiKey: "api-key",
    phone: null,
    groupId: "123456789@g.us",
    timeoutMs: 1_000,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return new Response(JSON.stringify({ status: "queued", unique_id: "message-1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
  });

  await client.sendGroupMessage("Mentor did not answer");

  assert.equal(captured.url, "https://api.periskope.app/v1/message/send");
  assert.equal(captured.options.headers.Authorization, "Bearer api-key");
  assert.equal(captured.options.headers["x-phone"], undefined);
  assert.deepEqual(JSON.parse(captured.options.body), {
    chat_id: "123456789@g.us",
    message: "Mentor did not answer"
  });
});
