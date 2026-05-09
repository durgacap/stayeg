// =============================================================================
// Structured Logger Utility — StayEg
// =============================================================================
// Replaces raw console.log / console.error with a level-based, structured logger.
// - Production  → JSON lines  { timestamp, level, message, requestId?, ...meta }
// - Development → Coloured, human-readable output with caller source context
// =============================================================================

type LogLevel = "debug" | "info" | "warn" | "error";

const isProduction =
  typeof process !== "undefined" && process.env.NODE_ENV === "production";

// ---------------------------------------------------------------------------
// ANSI colour helpers (no-op in production where console may not interpret
// escape codes, and we emit plain JSON anyway)
// ---------------------------------------------------------------------------
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const RED = "\x1b[31m";
const GRAY = "\x1b[90m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

const LEVEL_STYLES: Record<LogLevel, { color: string; label: string }> = {
  debug: { color: GRAY, label: "DEBUG" },
  info: { color: GREEN, label: " INFO" },
  warn: { color: YELLOW, label: " WARN" },
  error: { color: RED, label: "ERROR" },
};

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

// ---------------------------------------------------------------------------
// Stack-trace caller extraction
// ---------------------------------------------------------------------------
function getCallerInfo(): string {
  try {
    const stack = new Error().stack;
    if (!stack) return "unknown";

    // Stack frames are separated by newlines. We want the frame that called
    // the log method. The first two frames are Error() and the log method
    // itself, so the third frame (index 2) is the caller.
    const lines = stack.split("\n");
    for (let i = 2; i < lines.length; i++) {
      const line = lines[i];

      // Skip node internals
      if (line.includes("(node:")) continue;

      // Match patterns like:
      //   "    at Object.method (/path/to/file.ts:10:5)"
      //   "    at method (/path/to/file.ts:10:5)"
      //   "    at /path/to/file.ts:10:5"
      const match = line.match(
        /^\s+at\s+(?:.*?\s+\()?(.*?):(\d+)(?::(\d+))?\)?$/,
      );
      if (match) {
        // Shorten the path: keep only the two most-relevant segments
        const fullPath = match[1];
        const parts = fullPath.replace(/\\/g, "/").split("/");
        const short =
          parts.length > 3
            ? parts.slice(-3).join("/")
            : parts.slice(-2).join("/");
        return `${short}:${match[2]}`;
      }
    }
  } catch {
    // Intentionally swallowed — logging should never throw
  }
  return "unknown";
}

// ---------------------------------------------------------------------------
// Internal log implementation
// ---------------------------------------------------------------------------
function log(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>,
  requestId?: string,
): void {
  // Debug is suppressed in production
  if (level === "debug" && isProduction) return;

  const timestamp = new Date().toISOString();
  const caller = getCallerInfo();

  // --- Production: structured JSON lines ------------------------------------
  if (isProduction) {
    const entry: Record<string, unknown> = {
      timestamp,
      level: level.toUpperCase(),
      message,
      caller,
    };
    if (requestId) entry.requestId = requestId;
    if (meta && Object.keys(meta).length > 0) {
      Object.assign(entry, meta);
    }
    console.log(JSON.stringify(entry));
    return;
  }

  // --- Development: coloured, human-readable --------------------------------
  const { color, label } = LEVEL_STYLES[level];
  const ts = `${DIM}${timestamp}${RESET}`;
  const lvl = `${color}${label}${RESET}`;
  const source = `${CYAN}${caller}${RESET}`;
  const reqPart = requestId ? `${DIM}[${requestId}]${RESET} ` : "";

  // Use the appropriate console method so devtools can filter by level
  const consoleFn =
    level === "error"
      ? console.error
      : level === "warn"
        ? console.warn
        : level === "debug"
          ? console.debug
          : console.log;

  if (meta && Object.keys(meta).length > 0) {
    consoleFn(`${ts} ${lvl} ${reqPart}${source}  ${message}`, meta);
  } else {
    consoleFn(`${ts} ${lvl} ${reqPart}${source}  ${message}`);
  }
}

// ---------------------------------------------------------------------------
// Public Logger interface
// ---------------------------------------------------------------------------
interface Logger {
  /** General operational messages */
  info(message: string, meta?: Record<string, unknown>): void;
  /** Potential issues that aren't errors yet */
  warn(message: string, meta?: Record<string, unknown>): void;
  /** Failures requiring attention */
  error(message: string, meta?: Record<string, unknown>): void;
  /** Verbose diagnostics — suppressed in production */
  debug(message: string, meta?: Record<string, unknown>): void;
  /**
   * Create a child logger that stamps every message with the given
   * `requestId`, useful for tracing a single request through the stack.
   */
  withRequestId(requestId: string): Logger;
}

// ---------------------------------------------------------------------------
// Factory: creates a Logger bound to an optional request ID
// ---------------------------------------------------------------------------
function createLogger(requestId?: string): Logger {
  const baseLog = (
    level: LogLevel,
    message: string,
    meta?: Record<string, unknown>,
  ) => log(level, message, meta, requestId);

  return {
    info: (message, meta) => baseLog("info", message, meta),
    warn: (message, meta) => baseLog("warn", message, meta),
    error: (message, meta) => baseLog("error", message, meta),
    debug: (message, meta) => baseLog("debug", message, meta),

    withRequestId(id: string): Logger {
      return createLogger(id);
    },
  };
}

// Default logger instance — no request ID attached
export const logger = createLogger();
