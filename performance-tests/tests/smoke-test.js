import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8097';

export const options = {
  vus: 5,
  duration: '10s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500']
  }
};

export default function () {
  const resHome = http.get(`${BASE_URL}/`, { tags: { endpoint: 'index_html' } });
  check(resHome, {
    'GET / status 200': (r) => r.status === 200,
    'HTML contains Road Rescue': (r) => r.body && r.body.includes('Road Rescue')
  });

  const resManifest = http.get(`${BASE_URL}/manifest.json`, { tags: { endpoint: 'manifest_json' } });
  check(resManifest, {
    'GET /manifest.json status 200': (r) => r.status === 200
  });

  const resSw = http.get(`${BASE_URL}/sw.js`, { tags: { endpoint: 'sw_js' } });
  check(resSw, {
    'GET /sw.js status 200': (r) => r.status === 200
  });

  const resProxy = http.post(
    `${BASE_URL}/api/overpass?test_fixture=eesl`,
    'data=' + encodeURIComponent('[out:json];node(around:15000,15.485,78.479);out;'),
    {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      tags: { endpoint: 'api_overpass_isolated' }
    }
  );
  check(resProxy, {
    'POST /api/overpass isolated status 200': (r) => r.status === 200
  });

  sleep(0.5);
}
