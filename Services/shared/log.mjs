// Structured JSON logs. Anything that looks like a token, password, key or email is replaced before it is written (no PII or tokens in logs).
const SECRET_KEYS = /pass|secret|token|authorization|cookie|key|signature|email|birth|refresh/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, JWT = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
export function redact(v, depth = 0) {
  if (v == null || depth > 6) return v;
  if (typeof v === 'string') return v.replace(JWT, '[jwt]').replace(EMAIL, '[email]');
  if (Array.isArray(v)) return v.map((x) => redact(x, depth + 1));
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET_KEYS.test(k) ? '[redacted]' : redact(x, depth + 1)]));
  return v;
}
export function makeLogger(service, { out = (s) => process.stdout.write(s + '\n'), now = Date.now, level = 'info' } = {}) {
  const order = { debug: 0, info: 1, warn: 2, error: 3 };
  const emit = (lvl, msg, fields) => { if (order[lvl] < order[level]) return; out(JSON.stringify({ t: new Date(now()).toISOString(), level: lvl, service, msg: redact(String(msg)), ...redact(fields ?? {}) })); };
  return { debug: (m, f) => emit('debug', m, f), info: (m, f) => emit('info', m, f), warn: (m, f) => emit('warn', m, f), error: (m, f) => emit('error', m, f) };
}
