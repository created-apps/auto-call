require("dotenv").config({ quiet: true });

const express = require("express");
const cron = require("node-cron");
const twilio = require("twilio");
const { loadConfig } = require("./config");
const { createCalendarClient } = require("./calendar");
const { createMeetParticipantsClient } = require("./meet-participants");
const { createUsersRepository } = require("./users");
const { createCaller } = require("./caller");
const { MeetingDeduper, createMeetingCheckJob } = require("./job");
const { createUpcomingMeetingJob } = require("./upcoming-job");
const { createPeriskopeClient } = require("./periskope");
const { createCallStatusService } = require("./call-status");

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
  const periskope = createPeriskopeClient({
    apiUrl: config.periskopeApiUrl,
    apiKey: config.periskopeApiKey,
    phone: config.periskopePhone,
    groupId: config.periskopeGroupId,
    timeoutMs: config.requestTimeoutMs
  });
  const callStatus = createCallStatusService({
    periskope,
    whatsappMessageTemplate: config.whatsappMissedCallMessage,
    timeZone: config.cronTimezone,
    contextTtlMs: config.callContextTtlMinutes * 60_000,
    logger
  });
  const caller = createCaller({
    accountSid: config.twilioAccountSid,
    authToken: config.twilioAuthToken,
    from: config.twilioPhoneNumber,
    message: config.callMessage,
    publicBaseUrl: config.publicBaseUrl,
    confirmationPrompt: config.callConfirmationPrompt,
    confirmationTimeoutSeconds: config.callConfirmationTimeoutSeconds
  });
  const dedupeTtlMs = config.callDedupeMinutes * 60_000;
  const checkMeetings = createMeetingCheckJob({
    calendar,
    participantClient,
    users,
    caller,
    deduper: new MeetingDeduper(dedupeTtlMs),
    callDelayMinutes: config.callDelayMinutes,
    logger
  });
  const checkUpcomingMeetings = createUpcomingMeetingJob({
    calendar,
    participantClient,
    users,
    caller,
    callStatus,
    deduper: new MeetingDeduper(dedupeTtlMs),
    minutesAhead: config.upcomingCallMinutes,
    allowedMentorEmails: config.upcomingMentorEmails,
    callMessageTemplate: config.upcomingCallMessage,
    logger
  });

  return { logger, checkMeetings, checkUpcomingMeetings, callStatus };
}

function createApp(state, { config, callStatus, logger, validateRequest = twilio.validateRequest }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.urlencoded({ extended: false }));
  app.get("/health", (_request, response) => {
    response.json({ status: "ok", scheduler: state });
  });
  app.post("/api/twilio/call-status", async (request, response) => {
    const signature = request.get("X-Twilio-Signature") || "";
    const webhookUrl = new URL(request.originalUrl, config.publicBaseUrl).toString();
    if (!validateRequest(config.twilioAuthToken, signature, webhookUrl, request.body)) {
      return response.status(403).json({ error: "Invalid Twilio signature" });
    }

    try {
      await callStatus.handleStatus({
        contextId: request.query.context,
        callSid: request.body.CallSid,
        status: request.body.CallStatus
      });
      return response.sendStatus(204);
    } catch (error) {
      logger.error("Twilio call-status webhook failed", { error: error.message });
      return response.status(500).json({ error: "Call-status processing failed" });
    }
  });
  app.post("/api/twilio/call-confirmation", async (request, response) => {
    const signature = request.get("X-Twilio-Signature") || "";
    const webhookUrl = new URL(request.originalUrl, config.publicBaseUrl).toString();
    if (!validateRequest(config.twilioAuthToken, signature, webhookUrl, request.body)) {
      return response.status(403).json({ error: "Invalid Twilio signature" });
    }

    try {
      const result = await callStatus.handleConfirmation({
        contextId: request.query.context,
        callSid: request.body.CallSid,
        digits: request.body.Digits || ""
      });
      const twimlResponse = new twilio.twiml.VoiceResponse();
      if (result.confirmed) {
        twimlResponse.say(
          { voice: "alice", language: "en-US" },
          "Thank you. Your response has been recorded."
        );
      }
      twimlResponse.hangup();
      return response.type("text/xml").send(twimlResponse.toString());
    } catch (error) {
      logger.error("Twilio call-confirmation webhook failed", {
        error: error.message
      });
      return response.status(500).json({ error: "Call-confirmation processing failed" });
    }
  });
  return app;
}

function start() {
  const config = loadConfig();
  if (!cron.validate(config.cronSchedule)) {
    throw new Error(`Invalid CRON_SCHEDULE: ${config.cronSchedule}`);
  }

  const { logger, checkMeetings, checkUpcomingMeetings, callStatus } =
    buildService(config);
  const state = {
    running: false,
    lastRunAt: null,
    lastCompletedAt: null,
    lastSummary: null,
    lastError: null
  };
  const app = createApp(state, { config, callStatus, logger });

  async function runJob() {
    if (state.running) {
      logger.info("Skipping overlapping meeting check");
      return;
    }
    state.running = true;
    state.lastRunAt = new Date().toISOString();
    state.lastError = null;
    try {
      const [postStart, upcoming] = await Promise.all([
        checkMeetings(),
        checkUpcomingMeetings()
      ]);
      state.lastSummary = { postStart, upcoming };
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

