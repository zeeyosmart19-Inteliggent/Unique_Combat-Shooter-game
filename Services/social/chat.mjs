// Text chat pipeline (phase 20.3): everything that happens between "player pressed send" and "other players see it". Free text goes through this; quick chat is ids only and needs no filter.
import { fail } from '../shared/errors.mjs';
const CHANNELS = ['party', 'team', 'match', 'whisper'];
const BAD = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'whore', 'slut', 'rape', 'kys', 'retard'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '+': 't', '€': 'e' };
// Lookalike letters from other alphabets that are used to slip words past filters.
const CONF = { 'ƒ': 'f', 'а': 'a', 'е': 'e', 'о': 'o', 'с': 'c', 'р': 'p', 'х': 'x', 'і': 'i', 'ѕ': 's', 'ο': 'o', 'ν': 'v', 'ı': 'i' };
/** Folds case, leet speak, spacing, punctuation, repeated letters and invisible characters, so "f u c k", "f.u.c.k", "fvck", "ƒuck" and "fuuuck" all reach the same text. */
export const fold = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '').toLowerCase().replace(/[ƒасореxіѕονı]/g, (c) => CONF[c] ?? c).replace(/[01345878@$!+€]/g, (c) => LEET[c] ?? c).replace(/v(?=[aeiou]?ck)/g, 'u').replace(/[^a-z]+/g, '').replace(/(.)\1+/g, '$1');
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\s*(\.|dot)\s*(com|net|org|io|gg|ru|xyz|tv|me|co|ly)\b|\b\d{1,3}(\.\d{1,3}){3}\b|discord\s*\.?\s*gg)/i;
// Words that contain a blocked string by accident (the "Scunthorpe problem"). Removed before folding. The list is a starting point; real moderation needs per-language lists and review of false positives.
const INNOCENT = ['scunthorpe', 'cocktail', 'shitake', 'shiitake', 'therapist', 'grape', 'drape', 'scrape', 'sharpen', 'skyscraper'];
export function filter(text, { block = BAD, allowLinks = false } = {}) {
  const f = fold(INNOCENT.reduce((t, w) => t.replace(new RegExp(w, 'gi'), ' '), String(text))), hits = block.map(fold).filter((b) => f.includes(b)); const link = !allowLinks && LINK.test(String(text).normalize('NFKD').replace(/[\u200b-\u200f\u2060\ufeff]/g, ''));
  return { clean: !hits.length && !link, reasons: [...(hits.length ? ['language'] : []), ...(link ? ['link'] : [])] };
}
export class Chat {
  constructor({ social, now = Date.now, maxLen = 200, burst = 5, perSeconds = 5, bufferSize = 50, allow = () => true } = {}) { Object.assign(this, { social, now, maxLen, burst, perSeconds, bufferSize, allow }); this.sent = new Map(); this.last = new Map(); this.shadow = new Set(); this.buffers = new Map(); this.saved = []; }
  shadowMute(a) { this.shadow.add(a); } unmute(a) { this.shadow.delete(a); }
  /** members: ids in the channel. Returns who receives it. A shadow-muted sender sees their own message and nobody else does. */
  send({ from, channel, members, text, to = null }) {
    if (!CHANNELS.includes(channel)) fail(400, 'bad_channel'); const t = this.now();
    const body = String(text ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u2060\ufeff]/g, '').trim(); if (!body) fail(400, 'empty'); if (body.length > this.maxLen) fail(400, 'too_long');
    const h = (this.sent.get(from) ?? []).filter((x) => t - x < this.perSeconds * 1000); if (h.length >= this.burst) fail(429, 'slow_down'); h.push(t); this.sent.set(from, h);
    const l = this.last.get(from); if (l && l.text === body && t - l.at < 10e3) fail(429, 'duplicate'); this.last.set(from, { text: body, at: t });
    const f = filter(body); if (!f.clean) fail(422, 'message_blocked', f.reasons);
    let to_ = channel === 'whisper' ? [to] : members.filter((m) => m !== from); if (channel === 'whisper' && !to) fail(400, 'no_recipient');
    to_ = to_.filter((r) => this.social.canChat(from, r) && this.allow(r, from)); const key = `${channel}:${[from, ...(channel === 'whisper' ? [to] : members)].sort().join(',')}`, buf = this.buffers.get(key) ?? []; buf.push({ from, text: body, at: t, shadow: this.shadow.has(from) }); if (buf.length > this.bufferSize) buf.shift(); this.buffers.set(key, buf);
    return { delivered: this.shadow.has(from) ? [] : to_, echo: { from, text: body, at: t }, key };
  }
  /** Nothing is stored unless somebody reports it: then the rolling buffer of that channel is copied into the report. */
  report(key, reporter, target) { const buf = (this.buffers.get(key) ?? []).slice(-50); const rec = { reporter, target, at: this.now(), messages: buf.map(({ shadow, ...m }) => m) }; this.saved.push(rec); return rec; }
}
