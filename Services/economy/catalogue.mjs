// Cosmetic catalogue: CSV reader and build-time validator. Cosmetics never change gameplay: `gameplayNeutral` must be true on every row.
export const CATEGORIES = ['outfit', 'backpack', 'glider', 'harvest_tool', 'wrap', 'emote', 'victory', 'trail'];
export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export const PRICE = { common: 300, uncommon: 600, rare: 1200, epic: 1800, legendary: 2800 };
export const COLUMNS = ['id', 'category', 'name', 'theme', 'rarity', 'price', 'variants', 'gameplayNeutral', 'chunk', 'artBrief'];
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() ?? []; return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
export const toCsv = (rows) => [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => (/[",\n]/.test(String(r[c])) ? `"${String(r[c]).replaceAll('"', '""')}"` : String(r[c]))).join(','))].join('\n') + '\n';
/** Returns a list of problems; empty means valid. assetExists(row) checks that the Unreal asset is there (build step). */
export function validateCatalogue(rows, { assetExists = () => true } = {}) {
  const err = [], seen = new Set();
  for (const r of rows) {
    const w = `${r.id || '(no id)'}`;
    if (!/^[a-z_]+\.[a-z0-9_]+$/.test(r.id ?? '')) err.push(`${w}: bad id`); if (seen.has(r.id)) err.push(`${w}: duplicate id`); seen.add(r.id);
    if (!CATEGORIES.includes(r.category)) err.push(`${w}: bad category`); else if (!String(r.id).startsWith(r.category + '.')) err.push(`${w}: id prefix does not match category`);
    if (!RARITIES.includes(r.rarity)) err.push(`${w}: bad rarity`);
    if (String(r.gameplayNeutral) !== 'true') err.push(`${w}: gameplayNeutral must be true`);
    if (!Number.isInteger(Number(r.price)) || Number(r.price) < 0) err.push(`${w}: bad price`);
    if (!r.name?.trim() || !r.theme?.trim()) err.push(`${w}: missing name or theme`); if ((r.artBrief ?? '').length < 80) err.push(`${w}: art brief too short`);
    if (!/^[a-z_]+$/.test(r.chunk ?? '')) err.push(`${w}: bad chunk`); if (!assetExists(r)) err.push(`${w}: asset missing`);
  }
  return err;
}
