require("dotenv").config({ quiet: true });

const express = require("express");
const cron = require("node-cron");
const { loadConfig } = require("./config");
const { createCalendarClient } = require("./calendar");
const { createMeetParticipantsClient } = require("./meet-participants");
const { createUsersRepository } = require("./users");
const { createCaller } = require("./caller");
const { MeetingDeduper, createMeetingCheckJob } = require("./job");

function createLogger() {
  function write(level, message, metadata = {}) {
    console[level](JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      message,
      ...metadata
    }));
  }
  return {
    info: (message, metadata) => write("info", message, metadata),
    error: (message, metadata) => write("error", message, metadata)
  };
}

function buildService(config) {
  const logger = createLogger();
  const calendar = createCalendarClient({
    calendarId: config.googleCalendarId,
    authOptions: config.googleAuth
  });
  const participantClient = createMeetParticipantsClient({
    endpoint: config.meetParticipantsEndpoint,
    recordingSecret: config.meetRecordingSecret,
    timeoutMs: config.requestTimeoutMs
  });
  const users = createUsersRepository({
    url: config.supabaseUrl,
    serviceRoleKey: config.supabaseServiceRoleKey,
    table: config.supabaseUsersTable
  });
  const caller = createCaller({
    accountSid: config.twilioAccountSid,
    authToken: config.twilioAuthToken,
    from: config.twilioPhoneNumber,
    message: config.callMessage
  });
  const deduper = new MeetingDeduper(config.callDedupeMinutes * 60_000);
  const checkMeetings = createMeetingCheckJob({
    calendar,
    participantClient,
    users,
    caller,
    deduper,
    callDelayMinutes: config.callDelayMinutes,
    logger
  });

  return { logger, checkMeetings };
}

function createApp(state) {
  const app = express();
  app.disable("x-powered-by");
  app.get("/health", (_request, response) => {
    response.json({ status: "ok", scheduler: state });
  });
  return app;
}

function start() {
  const config = loadConfig();
  if (!cron.validate(config.cronSchedule)) {
    throw new Error(`Invalid CRON_SCHEDULE: ${config.cronSchedule}`);
  }

  const { logger, checkMeetings } = buildService(config);
  const state = {
    running: false,
    lastRunAt: null,
    lastCompletedAt: null,
    lastSummary: null,
    lastError: null
  };
  const app = createApp(state);

  async function runJob() {
    if (state.running) {
      logger.info("Skipping overlapping meeting check");
      return;
    }
    state.running = true;
    state.lastRunAt = new Date().toISOString();
    state.lastError = null;
    try {
      state.lastSummary = await checkMeetings();
      logger.info("Meeting check completed", state.lastSummary);
    } catch (error) {
      state.lastError = error.message;
      logger.error("Meeting check failed", { error: error.message });
    } finally {
      state.running = false;
      state.lastCompletedAt = new Date().toISOString();
    }
  }

  const task = cron.schedule(config.cronSchedule, runJob, {
    timezone: config.cronTimezone,
    noOverlap: true
  });
  const server = app.listen(config.port, () => {
    logger.info("Auto-call server started", {
      port: config.port,
      cronSchedule: config.cronSchedule,
      cronTimezone: config.cronTimezone
    });
    if (config.runOnStartup) void runJob();
  });

  function shutdown(signal) {
    logger.info("Shutting down", { signal });
    task.stop();
    server.close(() => process.exit(0));
  }
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

if (require.main === module) {
  try {
    start();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { buildService, createApp, start };

