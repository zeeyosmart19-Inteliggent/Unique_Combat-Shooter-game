// Username and password policy. The blocklist here is a small starter list; a real list (and per-language lists) is a moderation task before launch.
const BLOCK = ['admin', 'moderator', 'support', 'staff', 'uniquecombat', 'zeeyo', 'nazi', 'hitler', 'fuck', 'shit', 'bitch', 'cunt', 'rape', 'nigg', 'fagg', 'whore', 'slut'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' };
export const normalizeName = (n) => String(n).toLowerCase().replace(/[0134578@$]/g, (c) => LEET[c]).replace(/[_\-.\s]+/g, '').replace(/(.)\1{2,}/g, '$1$1');
export function usernameProblem(name) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(name)) return 'bad_username';
  const n = normalizeName(name); return BLOCK.some((b) => n.includes(b)) ? 'username_not_allowed' : null;
}
const COMMON = new Set(['password1234', '1234567890', 'qwertyuiop', 'iloveyou123', 'letmein1234', 'uniquecombat']);
export const passwordProblem = (p) => (typeof p !== 'string' || p.length < 10 || p.length > 128 ? 'bad_password' : COMMON.has(p.toLowerCase()) || /^(.)\1+$/.test(p) ? 'weak_password' : null);
export const normalizeEmail = (e) => String(e).trim().toLowerCase();
export const emailProblem = (e) => (typeof e !== 'string' || e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()) ? 'bad_email' : null);
