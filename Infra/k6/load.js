// k6 load test for the gateway: ramps to 5,000 requests per second of health checks and logins-with-refresh mix.
// STATUS: written, never run (needs k6 and a deployed stack). Run: k6 run -e BASE=https://staging.example.invalid Infra/k6/load.js
import http from 'k6/http';
import { check } from 'k6';
export const options = {
  scenarios: { ramp: { executor: 'ramping-arrival-rate', startRate: 100, timeUnit: '1s', preAllocatedVUs: 2000, maxVUs: 10000, stages: [ { target: 1000, duration: '2m' }, { target: 5000, duration: '5m' }, { target: 5000, duration: '10m' }, { target: 0, duration: '1m' } ] } },
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<300'] },
};
const BASE = __ENV.BASE || 'http://127.0.0.1:8080';
export default function () {
  const r = Math.random();
  if (r < 0.7) check(http.get(`${BASE}/healthz`), { ok: (x) => x.status === 200 });
  else if (r < 0.9) check(http.get(`${BASE}/v1/queue`, { headers: { authorization: `Bearer ${__ENV.TOKEN || 'x'}` } }), { handled: (x) => x.status === 200 || x.status === 401 });
  else check(http.post(`${BASE}/v1/auth/refresh`, JSON.stringify({ refreshToken: 'x'.repeat(40), deviceId: 'k6-device-0001' }), { headers: { 'content-type': 'application/json' } }), { rejected: (x) => x.status === 401 });
}
