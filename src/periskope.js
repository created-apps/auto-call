function createPeriskopeClient({
  apiUrl,
  apiKey,
  phone,
  groupId,
  timeoutMs,
  fetchImpl = fetch
}) {
  return {
    async sendGroupMessage(message) {
      const headers = {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      };
      if (phone) headers["x-phone"] = phone;

      const response = await fetchImpl(apiUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({ chat_id: groupId, message }),
        signal: AbortSignal.timeout(timeoutMs)
      });
      const responseText = await response.text();
      let body;
      try {
        body = responseText ? JSON.parse(responseText) : {};
      } catch {
        body = {};
      }

      if (!response.ok) {
        const detail = body.message || body.error || responseText.slice(0, 300);
        throw new Error(`Periskope message failed (HTTP ${response.status}): ${detail}`);
      }

      return body;
    }
  };
}

module.exports = { createPeriskopeClient };

