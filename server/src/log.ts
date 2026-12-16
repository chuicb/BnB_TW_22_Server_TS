// Minimal structured logger: one JSON object per line.
export type LogFields = Record<string, unknown>;

function emit(level: string, msg: string, fields?: LogFields): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg,
    ...(fields ?? {}),
  });
  if (level === "error") console.error(line);
  else console.log(line);
}

export const log = {
  info: (msg: string, fields?: LogFields) => emit("info", msg, fields),
  warn: (msg: string, fields?: LogFields) => emit("warn", msg, fields),
  error: (msg: string, fields?: LogFields) => emit("error", msg, fields),
  debug: (msg: string, fields?: LogFields) => {
    if (process.env["BNB_DEBUG"] === "1") emit("debug", msg, fields);
  },
};
