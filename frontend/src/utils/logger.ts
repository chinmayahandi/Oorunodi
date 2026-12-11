const SENSITIVE_KEY_PATTERN = /(password|token|secret|api[-_]?key|authorization|cookie)/i;

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      clean[key] = SENSITIVE_KEY_PATTERN.test(key) ? "[REDACTED]" : sanitizeValue(val);
    }
    return clean;
  }
  return value;
}

const isDev = process.env.NODE_ENV !== "production";

export const devLogger = {
  info(message: string, context?: unknown): void {
    if (!isDev) return;
    if (context !== undefined) {
      console.info(`[OoruNodi] ${message}`, sanitizeValue(context));
    } else {
      console.info(`[OoruNodi] ${message}`);
    }
  },
  warn(message: string, context?: unknown): void {
    if (!isDev) return;
    if (context !== undefined) {
      console.warn(`[OoruNodi] ${message}`, sanitizeValue(context));
    } else {
      console.warn(`[OoruNodi] ${message}`);
    }
  },
  error(message: string, context?: unknown): void {
    if (!isDev) return;
    if (context !== undefined) {
      console.error(`[OoruNodi] ${message}`, sanitizeValue(context));
    } else {
      console.error(`[OoruNodi] ${message}`);
    }
  },
};
