function requireEnv(env, name) {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function numberEnv(env, name, fallback) {
  const value = env[name] === undefined ? fallback : Number(env[name]);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return value;
}

function booleanEnv(env, name, fallback = false) {
  if (env[name] === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(env[name].trim().toLowerCase());
}

function textEnv(env, name, fallback) {
  return (env[name]?.trim() || fallback).replace(/\\n/g, "\n");
}

function optionalEnv(env, name) {
  return env[name]?.trim() || null;
}

function emailSetEnv(env, name) {
  const emails = requireEnv(env, name)
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (emails.some((email) => !email.includes("@"))) {
    throw new Error(`${name} must contain comma-separated email addresses`);
  }
  return new Set(emails);
}

function loadConfig(env = process.env) {
  return {
    port: numberEnv(env, "PORT", 3000),
    cronSchedule: env.CRON_SCHEDULE?.trim() || "* * * * *",
    cronTimezone: env.CRON_TIMEZONE?.trim() || "Asia/Kolkata",
    runOnStartup: booleanEnv(env, "RUN_ON_STARTUP", false),
    callDelayMinutes: numberEnv(env, "CALL_DELAY_MINUTES", 8),
    upcomingCallMinutes: numberEnv(env, "UPCOMING_CALL_MINUTES", 10),
    upcomingMentorEmails: emailSetEnv(env, "UPCOMING_MENTOR_EMAILS"),
    callDedupeMinutes: numberEnv(env, "CALL_DEDUPE_MINUTES", 180),
    callContextTtlMinutes: numberEnv(env, "CALL_CONTEXT_TTL_MINUTES", 1440),
    callConfirmationTimeoutSeconds: numberEnv(
      env,
      "CALL_CONFIRMATION_TIMEOUT_SECONDS",
      7
    ),
    requestTimeoutMs: numberEnv(env, "REQUEST_TIMEOUT_MS", 10_000),
    publicBaseUrl: requireEnv(env, "PUBLIC_BASE_URL").replace(/\/$/, ""),
    googleCalendarId: requireEnv(env, "GOOGLE_CALENDAR_ID"),
    googleAuth: {
      clientId: requireEnv(env, "GOOGLE_CALENDAR_CLIENT_ID"),
      clientSecret: requireEnv(env, "GOOGLE_CALENDAR_CLIENT_SECRET"),
      refreshToken: requireEnv(env, "GOOGLE_CALENDAR_REFRESH_TOKEN")
    },
    meetParticipantsEndpoint: requireEnv(env, "MEET_PARTICIPANTS_ENDPOINT"),
    meetRecordingSecret: requireEnv(env, "MEET_RECORDING_SECRET"),
    supabaseUrl: requireEnv(env, "SUPABASE_URL"),
    supabaseServiceRoleKey: requireEnv(env, "SUPABASE_SERVICE_ROLE_KEY"),
    supabaseUsersTable: env.SUPABASE_USERS_TABLE?.trim() || "users",
    twilioAccountSid: requireEnv(env, "TWILIO_ACCOUNT_SID"),
    twilioAuthToken: requireEnv(env, "TWILIO_AUTH_TOKEN"),
    twilioPhoneNumber: requireEnv(env, "TWILIO_PHONE_NUMBER"),
    callMessage: textEnv(
      env,
      "CALL_MESSAGE",
      "Hello! This is an automated reminder about your upcoming class."
    ),
    upcomingCallMessage: textEnv(
      env,
      "UPCOMING_CALL_MESSAGE",
      "Hello {mentor}. This is a reminder that your class, {class}, starts in {minutes} minutes."
    ),
    callConfirmationPrompt: textEnv(
      env,
      "CALL_CONFIRMATION_PROMPT",
      "Press 1 to acknowledge this reminder."
    ),
    periskopeApiUrl:
      optionalEnv(env, "PERISKOPE_API_URL") ||
      "https://api.periskope.app/v1/message/send",
    periskopeApiKey: requireEnv(env, "PERISKOPE_API_KEY"),
    periskopeGroupId: requireEnv(env, "PERISKOPE_GROUP_ID"),
    periskopePhone: optionalEnv(env, "PERISKOPE_PHONE"),
    whatsappMissedCallMessage: textEnv(
      env,
      "WHATSAPP_MISSED_CALL_MESSAGE",
      "⚠️ Mentor did not pick up the pre-class reminder call.\nMentor: {mentor}\nEmail: {mentor_email}\nClass: {class}\nStart: {start_time}\nMeet: {meet_link}\nCall status: {call_status}"
    )
  };
}

module.exports = { loadConfig };

