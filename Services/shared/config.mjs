// Typed configuration from environment variables. Missing or malformed required values stop the service at start, with the variable named (never its value).
export function loadConfig(env, spec) {
  const out = {}, problems = [];
  for (const [name, rule] of Object.entries(spec)) {
    const raw = env[name];
    if (raw === undefined || raw === '') { if (rule.default !== undefined) { out[rule.as ?? name] = rule.default; continue; } if (rule.required !== false) { problems.push(`${name} is required`); } continue; }
    let v = raw;
    if (rule.type === 'int') { v = Number(raw); if (!Number.isInteger(v) || (rule.min !== undefined && v < rule.min) || (rule.max !== undefined && v > rule.max)) { problems.push(`${name} must be an integer${rule.min !== undefined ? ` >= ${rule.min}` : ''}`); continue; } }
    else if (rule.type === 'bool') v = ['1', 'true', 'yes'].includes(String(raw).toLowerCase());
    else if (rule.minLength && raw.length < rule.minLength) { problems.push(`${name} must be at least ${rule.minLength} characters`); continue; }
    else if (rule.oneOf && !rule.oneOf.includes(raw)) { problems.push(`${name} must be one of ${rule.oneOf.join('|')}`); continue; }
    out[rule.as ?? name] = v;
  }
  if (problems.length) throw new Error('Invalid configuration: ' + problems.join('; '));
  return out;
}
