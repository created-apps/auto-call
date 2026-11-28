# Auto Call

An Express service that checks Google Calendar every minute. It picks up meetings during their calendar start-minute, queues them, and eight minutes after each Google Meet event starts it:

1. Sends the Meet URL to the participant service.
2. Continues only when `mentor_joined` is explicitly `false`; `in_call` is ignored.
3. Looks up `users.phone_number` in Supabase using `mentor_email`.
4. Starts a Twilio voice call.

It also checks the calendar `UPCOMING_CALL_MINUTES` ahead and immediately places a pre-class reminder call with `UPCOMING_CALL_MESSAGE`. This pre-meeting call is restricted to the comma-separated `UPCOMING_MENTOR_EMAILS` allowlist, and the mentor must also exist in the configured Supabase `users` table with a `phone_number`. The mentor must press `1` within `CALL_CONFIRMATION_TIMEOUT_SECONDS` to acknowledge the reminder. Busy, no-answer, failed, canceled, voicemail, timeout, and any digit other than `1` cause the service to send `WHATSAPP_MISSED_CALL_MESSAGE` to `PERISKOPE_GROUP_ID` through Periskope.

## Setup

Node.js 22 or newer is required. With `nvm`, run `nvm use` from this directory.

```bash
cp .env.example .env
npm install
npm start
```

Fill every required value in `.env`. Google Calendar uses OAuth2 through `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, and `GOOGLE_CALENDAR_REFRESH_TOKEN`; no service-account file is needed. The refresh token must have the `calendar.readonly` scope. Use `GOOGLE_CALENDAR_ID=primary` for the OAuth user's primary calendar, or provide another calendar ID that user can access.

Set `PUBLIC_BASE_URL` to the public HTTPS origin of the deployed service so Twilio can reach and sign the call-status webhook. Configure `PERISKOPE_API_KEY` and a WhatsApp group chat ID ending in `@g.us` as `PERISKOPE_GROUP_ID`. `PERISKOPE_PHONE` is optional for group messages.

The participant request is configured entirely through environment variables:

```http
POST ${MEET_PARTICIPANTS_ENDPOINT}
Content-Type: application/json
X-Meet-Recording-Secret: ${MEET_RECORDING_SECRET}

{"meet_link":"https://meet.google.com/abc-defg-hij"}
```

The Supabase service-role key must remain server-side. `phone_number` values must use E.164 format, such as `+919876543210`.

## Endpoints

- `GET /health` reports server and scheduler state.
- `POST /api/twilio/call-status` receives signed Twilio answer and completion callbacks.
- `POST /api/twilio/call-confirmation` receives signed Twilio keypad results.

The scheduler defaults to `* * * * *` in `Asia/Kolkata`. Each tick picks up only meetings starting during that minute. A meeting starting at 10:00 is queued by the 10:00 tick, then processed once its `CALL_DELAY_MINUTES` threshold is reached at 10:08. Pending meetings and call deduplication are held in process memory, so deploy with one replica and avoid restarting the service during the delay window.

Twilio call contexts are also stored in memory until `CALL_CONTEXT_TTL_MINUTES` expires. A restart between placing an upcoming call and receiving its final Twilio callback prevents the WhatsApp fallback for that call.

## Tests

```bash
npm test
```
