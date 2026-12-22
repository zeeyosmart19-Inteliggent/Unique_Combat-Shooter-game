// Small JSON-schema-style validator for request bodies (the subset the API uses: type, required, properties, enum, min/max, pattern, items, additionalProperties:false).
import { ApiError } from './errors.mjs';
export function validate(schema, value, path = '$') {
  const err = (m) => { throw new ApiError(400, 'invalid_request', `${path}: ${m}`); };
  const t = schema.type;
  if (t === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) err('object expected');
    for (const k of schema.required ?? []) if (!(k in value)) err(`missing ${k}`);
    for (const [k, v] of Object.entries(value)) { const s = schema.properties?.[k]; if (!s) { if (schema.additionalProperties === false) err(`unknown field ${k}`); continue; } validate(s, v, `${path}.${k}`); }
  } else if (t === 'string') {
    if (typeof value !== 'string') err('string expected'); if (schema.minLength !== undefined && value.length < schema.minLength) err('too short'); if (schema.maxLength !== undefined && value.length > schema.maxLength) err('too long');
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) err('bad format'); if (schema.enum && !schema.enum.includes(value)) err('not allowed');
  } else if (t === 'integer' || t === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value) || (t === 'integer' && !Number.isInteger(value))) err(`${t} expected`);
    if (schema.minimum !== undefined && value < schema.minimum) err('too small'); if (schema.maximum !== undefined && value > schema.maximum) err('too large');
  } else if (t === 'boolean') { if (typeof value !== 'boolean') err('boolean expected'); }
  else if (t === 'array') { if (!Array.isArray(value)) err('array expected'); if (schema.maxItems !== undefined && value.length > schema.maxItems) err('too many'); value.forEach((x, i) => validate(schema.items ?? {}, x, `${path}[${i}]`)); }
  return value;
}
