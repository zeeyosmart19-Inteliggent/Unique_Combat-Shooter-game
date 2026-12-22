// Telemetry stub: validates against the shared catalogue, counts, and optionally appends NDJSON. Replace the sink with a warehouse later.
// It never stores the caller's address. Anonymous by design, so treat the numbers as estimates: anyone can post to it.
import { readFileSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import { ApiError } from './core.mjs';

// Generated copy of Content-Data/telemetry/events.json (Tools/gen_telemetry.py).
export const CATALOGUE = JSON.parse(readFileSync(new URL('./telemetry-events.json', import.meta.url)));
const ok = { string: (v) => typeof v === 'string' && v.length <= 128, int: (v) => Number.isSafeInteger(v), float: (v) => Number.isFinite(v), bool: (v) => typeof v === 'boolean' };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** Mirrors UCRules::LooksSensitive. */
export const looksSensitive = (v) => /[^@]@.*\./.test(v) || /bearer |ticket=/i.test(v) || /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/.test(v)
  || v.split(/[^\w-]/).some((run) => run.length >= 24 && /\d/.test(run) && !UUID.test(run));

export class Telemetry {
  constructor({ file } = {}) { this.counts = {}; this.file = file; }
  check(e) {
    const def = e && typeof e === 'object' && Object.hasOwn(CATALOGUE.events, e.event) ? CATALOGUE.events[e.event] : null;
    if (!def || !Number.isSafeInteger(e.t)) return null;
    const types = { ...CATALOGUE.common, ...def.fields }, out = { event: e.event, t: e.t };
    for (const [k, v] of Object.entries(e)) {
      if (k === 'event' || k === 't') continue;
      if (!Object.hasOwn(types, k) || !ok[types[k]](v) || (typeof v === 'string' && looksSensitive(v))) return null;
      out[k] = v;
    }
    return Object.keys(CATALOGUE.common).every((k) => k in out) ? out : null;
  }
  ingest({ events }) {
    if (!Array.isArray(events) || !events.length || events.length > 100) throw new ApiError(400, 'bad_events');
    const good = events.map((e) => this.check(e)).filter(Boolean);
    for (const e of good) this.counts[e.event] = (this.counts[e.event] ?? 0) + 1;
    if (this.file && good.length) appendFile(this.file, good.map((e) => JSON.stringify(e)).join('\n') + '\n').catch((e) => console.error('telemetry sink', e.code));
    return { accepted: good.length, rejected: events.length - good.length };
  }
}
