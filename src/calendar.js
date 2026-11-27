const { google } = require("googleapis");

const MEET_URL_PATTERN = /https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i;

function extractMeetLink(event) {
  if (event.hangoutLink) return event.hangoutLink;

  const videoEntry = event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === "video" && entry.uri?.includes("meet.google.com")
  );
  if (videoEntry?.uri) return videoEntry.uri;

  const searchableText = [event.location, event.description].filter(Boolean).join(" ");
  return searchableText.match(MEET_URL_PATTERN)?.[0] || null;
}

function createCalendarClient({ calendarId, authOptions }) {
  const auth = new google.auth.OAuth2(
    authOptions.clientId,
    authOptions.clientSecret
  );
  auth.setCredentials({ refresh_token: authOptions.refreshToken });
  const calendar = google.calendar({ version: "v3", auth });

  return {
    async listMeetings({ timeMin, timeMax }) {
      const response = await calendar.events.list({
        calendarId,
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        singleEvents: true,
        orderBy: "startTime",
        conferenceDataVersion: 1,
        maxResults: 100
      });

      return (response.data.items || [])
        .filter((event) => event.status !== "cancelled")
        .map((event) => ({
          id: event.id,
          title: event.summary || "Untitled meeting",
          startTime: event.start?.dateTime || event.start?.date || null,
          endTime: event.end?.dateTime || event.end?.date || null,
          meetLink: extractMeetLink(event)
        }))
        .filter((event) => event.meetLink);
    }
  };
}

module.exports = { createCalendarClient, extractMeetLink };

