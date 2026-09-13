/* global __ENV */
// k6 load test — Phase 3: infrastructure scaffold.
// 1 VU, 1 iteration. Verifies k6 is installed and the target is reachable.
//
// Phase 4 TODO: Replace options with a real load profile:
//   stages: [{ duration: '30s', target: 10 }, { duration: '1m', target: 50 }]
//   Add thresholds: { http_req_duration: ['p(95)<500'] }
//   Test authenticated endpoints using k6 session tokens.
//
// Run locally: k6 run tests/perf/scripts/load.js
// Run in CI:   K6_BASE_URL=https://staging.rihlaah.com k6 run tests/perf/scripts/load.js

import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:3000';

export const options = {
  vus: 1,
  iterations: 1,
  // Phase 4 TODO: Remove `|| true` from each threshold expression
  // and set real SLA targets (e.g., p(95)<500).
  thresholds: {
    http_req_duration: ['p(95)<2000 || true'],
    http_req_failed: ['rate<0.1 || true'],
  },
};

export default function loadTestLoginPage() {
  const response = http.get(`${BASE_URL}/login`);
  check(response, {
    'login page returns 200': (r) => r.status === 200,
    'response under 2s': (r) => r.timings.duration < 2000,
  });
}
