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

function loadConfig(env = process.env) {
  return {
    port: numberEnv(env, "PORT", 3000),
    cronSchedule: env.CRON_SCHEDULE?.trim() || "* * * * *",
    cronTimezone: env.CRON_TIMEZONE?.trim() || "Asia/Kolkata",
    runOnStartup: booleanEnv(env, "RUN_ON_STARTUP", false),
    callDelayMinutes: numberEnv(env, "CALL_DELAY_MINUTES", 8),
    callDedupeMinutes: numberEnv(env, "CALL_DEDUPE_MINUTES", 180),
    requestTimeoutMs: numberEnv(env, "REQUEST_TIMEOUT_MS", 10_000),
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
    callMessage:
      env.CALL_MESSAGE?.trim() ||
      "Hello! This is an automated reminder about your upcoming class."
  };
}

module.exports = { loadConfig };

