// Face and body choices. Mirrors Rules/Appearance.h; test/appearance.test.mjs fails when the two differ.
const SLIDERS = [[-1, 1], [-.8, .8], [-.8, .8], [-1, 1], [-.9, 1], [-.8, .9], [-1, 1], [-.6, .6], [-.6, .6], [-.8, .8], [-.8, .8], [-.8, .8], [-.9, 1], [-.8, .8], [-.8, .8], [-.6, 1], [-.9, .9], [-1, 1], [-1, 1], [-.8, .8], [-.8, .8], [-.7, .7], [-.8, .8], [-.9, .9]];
const LOOKS = [0, 12, 10, 16, 6, 6, 8, 2];   // number of options, 0 = any byte
const VERSION = 1;
const toByte = (v) => Math.min(255, Math.max(1, Math.trunc(128.5 + v * 127)));
export const TABLES = { SLIDERS, LOOKS, VERSION };
/** Exactly one well-formed appearance with every value inside its limits. */
export function validAppearance(hex) {
  if (typeof hex !== 'string' || hex.length !== (1 + SLIDERS.length + LOOKS.length) * 2 || !/^[0-9a-f]+$/.test(hex)) return false;
  const b = Buffer.from(hex, 'hex');
  return b[0] === VERSION && SLIDERS.every(([lo, hi], i) => b[1 + i] >= toByte(lo) && b[1 + i] <= toByte(hi)) && LOOKS.every((n, i) => n === 0 || b[1 + SLIDERS.length + i] < n);
}
