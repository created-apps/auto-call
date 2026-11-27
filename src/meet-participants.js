function createMeetParticipantsClient({ endpoint, recordingSecret, timeoutMs, fetchImpl = fetch }) {
  return {
    async checkMentorJoined(meetLink) {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Meet-Recording-Secret": recordingSecret
        },
        body: JSON.stringify({ meet_link: meetLink }),
        signal: AbortSignal.timeout(timeoutMs)
      });

      const bodyText = await response.text();
      let body;
      try {
        body = bodyText ? JSON.parse(bodyText) : {};
      } catch {
        throw new Error(`Participant service returned non-JSON (HTTP ${response.status})`);
      }

      if (!response.ok) {
        const message = body.error || body.message || bodyText.slice(0, 300);
        throw new Error(`Participant service failed (HTTP ${response.status}): ${message}`);
      }

      return body;
    }
  };
}

module.exports = { createMeetParticipantsClient };

