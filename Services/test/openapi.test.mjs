import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Every route the gateway serves for clients must appear in the OpenAPI file, and every operation in it must have an id.
const spec = JSON.parse(readFileSync(new URL('../openapi/openapi.json', import.meta.url)));
const src = readFileSync(new URL('../gateway/app.mjs', import.meta.url), 'utf8');
test('openapi covers the gateway routes', () => {
  const served = [...src.matchAll(/'(GET|POST|DELETE) (\/v1\/[^']+|\/healthz)'/g)].map((m) => [m[1].toLowerCase(), m[2]]);
  assert.ok(served.length >= 9);
  for (const [verb, path] of served) { const p = spec.paths[path]; assert.ok(p?.[verb], `${verb} ${path} missing from openapi`); assert.ok(p[verb].operationId); }
  const ids = Object.values(spec.paths).flatMap((p) => Object.values(p).map((o) => o.operationId)); assert.equal(new Set(ids).size, ids.length);
});
