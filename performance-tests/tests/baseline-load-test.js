import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8097';

export const status200Count = new Counter('http_status_200');
export const status4xxCount = new Counter('http_status_4xx');
export const status5xxCount = new Counter('http_status_5xx');

// Configurable Baseline Performance Thresholds
export const options = {
  scenarios: {
    constant_baseline_load: {
      executor: 'constant-vus',
      vus: parseInt(__ENV.K6_VUS || '100', 10),
      duration: __ENV.K6_DURATION || '60s'
    }
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],        // < 1% request failure rate
    http_req_duration: [
      'p(95)<500',                         // P95 latency < 500ms
      'p(99)<1000',                        // P99 latency < 1000ms
      'avg<250'                            // Average latency < 250ms
    ],
    checks: ['rate>0.99']                  // > 99% functional check pass rate
  }
};

function recordStatus(res) {
  if (res.status >= 200 && res.status < 300) status200Count.add(1);
  else if (res.status >= 400 && res.status < 500) status4xxCount.add(1);
  else if (res.status >= 500) status5xxCount.add(1);
}

export default function () {
  // 1. Entry HTML shell
  const r1 = http.get(`${BASE_URL}/`, { tags: { endpoint: 'GET /' } });
  recordStatus(r1);
  check(r1, { 'GET / is 200': (r) => r.status === 200 });

  // 2. PWA Manifest
  const r2 = http.get(`${BASE_URL}/manifest.json`, { tags: { endpoint: 'GET /manifest.json' } });
  recordStatus(r2);
  check(r2, { 'GET /manifest.json is 200': (r) => r.status === 200 });

  // 3. Service Worker
  const r3 = http.get(`${BASE_URL}/sw.js`, { tags: { endpoint: 'GET /sw.js' } });
  recordStatus(r3);
  check(r3, { 'GET /sw.js is 200': (r) => r.status === 200 });

  // 4. Responsive CSS bundle
  const r4 = http.get(`${BASE_URL}/css/responsive.css`, { tags: { endpoint: 'GET /css/responsive.css' } });
  recordStatus(r4);
  check(r4, { 'GET /css/responsive.css is 200': (r) => r.status === 200 });

  // 5. Dashboard JS module
  const r5 = http.get(`${BASE_URL}/js/dashboard.js`, { tags: { endpoint: 'GET /js/dashboard.js' } });
  recordStatus(r5);
  check(r5, { 'GET /js/dashboard.js is 200': (r) => r.status === 200 });

  // 6. Isolated Overpass Proxy endpoint (strictly local fixture — zero external OSM/Overpass traffic)
  const r6 = http.post(
    `${BASE_URL}/api/overpass?test_fixture=eesl`,
    'data=' + encodeURIComponent('[out:json];node(around:15000,15.485,78.479);out;'),
    {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      tags: { endpoint: 'POST /api/overpass (isolated)' }
    }
  );
  recordStatus(r6);
  check(r6, {
    'POST /api/overpass isolated is 200': (r) => r.status === 200,
    'POST /api/overpass returns JSON elements': (r) => {
      try {
        return Array.isArray(JSON.parse(r.body).elements);
      } catch (_) {
        return false;
      }
    }
  });

  // Realistic pacing between user page loads (1s think time -> ~600 req/s ceiling at 100 VUs)
  sleep(1);
}
