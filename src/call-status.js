const { randomUUID } = require("node:crypto");

const NOT_ANSWERED_STATUSES = new Set(["busy", "no-answer", "failed", "canceled"]);

function renderTemplate(template, values) {
  return template.replace(/\{([a-z_]+)\}/gi, (match, key) => {
    const value = values[key];
    return value === undefined || value === null ? match : String(value);
  });
}

function formatStartTime(startTime, timeZone) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone
  }).format(new Date(startTime));
}

function createCallStatusService({
  periskope,
  whatsappMessageTemplate,
  timeZone,
  contextTtlMs,
  logger = console,
  clock = () => Date.now()
}) {
  const contexts = new Map();

  function prune() {
    const cutoff = clock() - contextTtlMs;
    for (const [id, context] of contexts) {
      if (context.createdAt < cutoff) contexts.delete(id);
    }
  }

  function registerUpcomingCall(details) {
    prune();
    const id = randomUUID();
    contexts.set(id, {
      ...details,
      createdAt: clock(),
      callSid: null,
      answered: false,
      fallbackSending: false,
      fallbackSent: false
    });
    return id;
  }

  function attachCallSid(id, callSid) {
    const context = contexts.get(id);
    if (context) context.callSid = callSid;
  }

  function cancel(id) {
    contexts.delete(id);
  }

  async function handleStatus({ contextId, callSid, status }) {
    prune();
    const context = contexts.get(contextId);
    if (!context) {
      logger.error("Twilio callback context not found", { callSid, status });
      return { found: false, fallbackSent: false };
    }

    context.callSid = callSid || context.callSid;
    if (status === "in-progress" || status === "completed") {
      context.answered = true;
    }

    if (
      NOT_ANSWERED_STATUSES.has(status) &&
      !context.fallbackSent &&
      !context.fallbackSending
    ) {
      context.fallbackSending = true;
      const message = renderTemplate(whatsappMessageTemplate, {
        mentor: context.mentorName,
        mentor_email: context.mentorEmail,
        class: context.classTitle,
        start_time: formatStartTime(context.startTime, timeZone),
        meet_link: context.meetLink,
        call_status: status
      });

      try {
        const result = await periskope.sendGroupMessage(message);
        context.fallbackSent = true;
        logger.info("Missed-call WhatsApp message queued", {
          callSid: context.callSid,
          calendarEventId: context.calendarEventId,
          periskopeMessageId: result.unique_id || null
        });
      } catch (error) {
        context.fallbackSending = false;
        throw error;
      }
    }

    return {
      found: true,
      answered: context.answered,
      fallbackSent: context.fallbackSent
    };
  }

  return { registerUpcomingCall, attachCallSid, cancel, handleStatus };
}

module.exports = {
  NOT_ANSWERED_STATUSES,
  createCallStatusService,
  renderTemplate
};

