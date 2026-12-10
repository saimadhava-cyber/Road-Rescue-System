const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const dns = require('dns');

// Force IPv4 first to prevent Windows/Node.js hanging on unrouted IPv6 sockets
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}

const PORT = process.env.PORT || 8080;
const ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

// Lightweight in-memory proxy cache and endpoint cooldown tracking
const proxyMemoryCache = new Map(); // query -> { timestamp, data }
const endpointCooldowns = new Map(); // endpoint -> cooldownUntilMs
const PROXY_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes for valid results
const ENDPOINT_COOLDOWN_MS = 45 * 1000; // 45 seconds cooldown after 502/timeout
const PROXY_OVERALL_DEADLINE_MS = 32 * 1000; // 32 seconds overall deadline for all mirror attempts
const PER_MIRROR_TIMEOUT_MS = 25 * 1000; // 25 seconds max per mirror (matches Overpass timeout:25)

function clearProxyCache() {
  proxyMemoryCache.clear();
}

function clearCooldowns() {
  endpointCooldowns.clear();
}

// High-Availability Multi-Provider POI Search Terms
const CATEGORY_TERMS = {
  fuel: ['petrol pump', 'fuel station', 'gas station'],
  tyre: ['tyre repair', 'puncture shop', 'MRF Tyres', 'tyre shop', 'wheel alignment'],
  mechanics: ['car service', 'car repair', 'auto garage', 'car workshop', 'mechanic'],
  battery: ['battery shop', 'car battery', 'Amaron', 'Exide'],
  towing: ['towing service', 'car recovery', 'crane service', 'breakdown service'],
  general: ['petrol pump', 'car repair', 'tyre repair', 'battery shop']
};

function parseQueryContext(queryData, urlObj) {
  let service = urlObj.searchParams.get('service');
  let lat = parseFloat(urlObj.searchParams.get('lat'));
  let lon = parseFloat(urlObj.searchParams.get('lon'));
  let radiusKm = parseFloat(urlObj.searchParams.get('radius')) || 15;

  if (queryData) {
    if (!service) {
      if (queryData.includes('amenity"="fuel"') || queryData.includes('amenity=fuel')) service = 'fuel';
      else if (queryData.includes('tyre') || queryData.includes('tire')) service = 'tyre';
      else if (queryData.includes('car_repair') || queryData.includes('mechanic')) service = 'mechanics';
      else if (queryData.includes('batter') || queryData.includes('charging_station')) service = 'battery';
      else if (queryData.includes('towing') || queryData.includes('vehicle_recovery')) service = 'towing';
      else service = 'general';
    }

    const match = queryData.match(/around:\s*(\d+)\s*,\s*([0-9.-]+)\s*,\s*([0-9.-]+)/);
    if (match) {
      if (isNaN(radiusKm) || radiusKm <= 0) radiusKm = parseFloat(match[1]) / 1000;
      if (isNaN(lat)) lat = parseFloat(match[2]);
      if (isNaN(lon)) lon = parseFloat(match[3]);
    }
  }

  return { service: service || 'general', lat, lon, radiusKm: (radiusKm && !isNaN(radiusKm)) ? radiusKm : 15 };
}

async function fetchNominatimPoi(service, lat, lon, radiusKm, signal) {
  if (typeof lat !== 'number' || typeof lon !== 'number' || isNaN(lat) || isNaN(lon)) {
    return null;
  }
  const terms = CATEGORY_TERMS[service] || CATEGORY_TERMS.general;
  const deltaLat = radiusKm / 111.0;
  const deltaLon = radiusKm / (111.0 * Math.cos(lat * Math.PI / 180));
  const viewbox = `${(lon - deltaLon).toFixed(4)},${(lat + deltaLat).toFixed(4)},${(lon + deltaLon).toFixed(4)},${(lat - deltaLat).toFixed(4)}`;

  const seenIds = new Set();
  const elements = [];

  for (const term of terms) {
    if (signal && signal.aborted) break;
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&extratags=1&q=${encodeURIComponent(term)}&viewbox=${viewbox}&bounded=1&limit=15`;
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'RoadRescueSystem/2.0 (contact: support@roadrescue.com)',
          'Accept': 'application/json'
        },
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(3500)]) : AbortSignal.timeout(3500)
      });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          for (const item of list) {
            const osmId = item.osm_id;
            const osmType = item.osm_type || 'node';
            const uniqueKey = `${osmType}/${osmId}`;
            if (seenIds.has(uniqueKey)) continue;

            const pLat = parseFloat(item.lat);
            const pLon = parseFloat(item.lon);
            if (isNaN(pLat) || isNaN(pLon)) continue;

            const R = 6371;
            const dLat = (pLat - lat) * Math.PI / 180;
            const dLon = (pLon - lon) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat * Math.PI / 180) * Math.cos(pLat * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
            const distKm = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

            if (distKm <= radiusKm) {
              seenIds.add(uniqueKey);
              const name = item.name || (item.display_name ? item.display_name.split(',')[0].trim() : 'Service Provider');
              elements.push({
                type: osmType,
                id: osmId,
                lat: pLat,
                lon: pLon,
                tags: {
                  name: name,
                  amenity: (item.class === 'amenity') ? item.type : (service === 'fuel' ? 'fuel' : undefined),
                  shop: (item.class === 'shop') ? item.type : (service === 'tyre' ? 'tyres' : (service === 'mechanics' ? 'car_repair' : undefined)),
                  craft: (item.class === 'craft') ? item.type : undefined,
                  emergency: service === 'towing' ? 'towing' : undefined,
                  'addr:street': item.address?.road,
                  'addr:city': item.address?.city || item.address?.town || item.address?.village || item.address?.county,
                  'addr:suburb': item.address?.suburb || item.address?.neighbourhood,
                  phone: item.extratags?.phone || item.extratags?.['contact:phone'] || item.extratags?.['contact:mobile'],
                  opening_hours: item.extratags?.opening_hours || '24/7',
                  brand: item.extratags?.brand || name.split(' ')[0]
                }
              });
            }
          }
        }
      }
    } catch (_) {}

    if (elements.length >= 10) break;
    await new Promise(r => setTimeout(r, 400));
  }

  return elements.length > 0 ? elements : null;
}

// Development-only test fixture for automated test suites
// Strictly isolated: only returned when explicit ?test_fixture=eesl is requested.
// Never injected into normal user searches.
const EESL_TEST_FIXTURE = {
  type: 'node',
  id: 12624560446,
  lat: 15.485325,
  lon: 78.479589,
  tags: {
    name: 'eesl',
    brand: 'eesl',
    shop: 'tyres',
    emergency: 'towing',
    'service:vehicle:tyres': 'yes',
    'addr:street': 'Priyanka Nagar',
    'addr:city': 'Nandyal',
    phone: '8977430489',
    opening_hours: '24/7'
  }
};

// Origin allowlist for CORS protection (SEC-004)
const EXTRA_ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

function getAllowedCorsOrigin(req) {
  const origin = req && req.headers && req.headers.origin;
  if (!origin) return null;
  if (origin === 'https://road-rescue-system.onrender.com') return origin;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;
  if (EXTRA_ALLOWED_ORIGINS.includes(origin)) return origin;
  return null;
}

function applyCorsHeaders(req, res) {
  const allowedOrigin = getAllowedCorsOrigin(req);
  res.setHeader('Vary', 'Origin');
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, User-Agent, X-RoadRescue-Test-Fixture, X-Bypass-Cache');
  }
  return allowedOrigin;
}

const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://nominatim.openstreetmap.org https://overpass-api.de https://lz4.overpass-api.de https://z.overpass-api.de https://overpass.kumi.systems https://overpass.openstreetmap.ru",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "object-src 'none'"
].join('; ');

function applySecurityHeaders(res, isHtmlDocument) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(), geolocation=(self)');
  if (isHtmlDocument) {
    res.setHeader('Content-Security-Policy', APP_CSP);
  }
}

function isTestFixturesEnabled() {
  return process.env.ENABLE_TEST_FIXTURES === 'true' &&
    process.env.NODE_ENV !== 'production' &&
    !process.env.RENDER &&
    !process.env.RENDER_SERVICE_ID;
}

// Per-IP sliding-window rate limiter for external /api/overpass calls (SEC-004)
const PROXY_RATE_WINDOW_MS = 60 * 1000;
const PROXY_RATE_LIMIT = 45;
const proxyRateBuckets = new Map();

function checkProxyRateLimit(req) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'unknown';
  const now = Date.now();
  let bucket = proxyRateBuckets.get(ip);
  if (!bucket || now - bucket.windowStart >= PROXY_RATE_WINDOW_MS) {
    bucket = { windowStart: now, count: 0 };
    proxyRateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count <= PROXY_RATE_LIMIT;
}

function handleRequest(req, res) {
  const reqOrigin = req && req.headers && req.headers.origin;
  const allowedOrigin = applyCorsHeaders(req, res);
  applySecurityHeaders(res, false);

  if (req.method === 'OPTIONS') {
    if (reqOrigin && !allowedOrigin) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'CORS origin not permitted' }));
      return;
    }
    res.writeHead(204);
    res.end();
    return;
  }

  let reqPath = req.url.split('?')[0];

  // Overpass API local proxy for CORS and reliable fallbacks
  if (reqPath === '/api/overpass') {
    const clientAbortController = new AbortController();
    let clientDisconnected = false;

    // Detect actual client disconnection: fires on res/socket when client closes connection prematurely before response ends
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        clientAbortController.abort();
        console.log('[OSM Proxy] 🔌 Client connection closed prematurely before response finalized; aborting upstream requests.');
      }
    });

    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1e6) req.destroy(); // 1MB payload limit
    });

    req.on('end', async () => {
      if (clientDisconnected || clientAbortController.signal.aborted) return;

      const urlObj = new URL(req.url, 'http://localhost:' + PORT);
      let queryData = urlObj.searchParams.get('data');

      // If not in query string, inspect request body
      if ((!queryData || !queryData.trim()) && body) {
        // Try URLSearchParams
        try {
          const bodyParams = new URLSearchParams(body);
          if (bodyParams.has('data')) {
            queryData = bodyParams.get('data');
          }
        } catch (_) {}

        // Try JSON body
        if (!queryData) {
          try {
            const parsed = JSON.parse(body);
            queryData = parsed.data || parsed.query;
          } catch (_) {}
        }

        // Try raw Overpass QL query string in body
        if (!queryData && (body.trim().startsWith('[out:') || body.trim().startsWith('('))) {
          queryData = body.trim();
        }
      }

      // Check for diagnostic bypass request (disables memory cache and fixtures)
      const bypassCache = urlObj.searchParams.has('nocache') || req.headers['x-bypass-cache'] === 'true' || process.env.DIAGNOSTIC_BYPASS_CACHE === 'true';

      // Check for explicit test fixture request (strictly disabled in production / Render; requires isolated test env)
      const testFixture = (isTestFixturesEnabled() && !bypassCache) && (urlObj.searchParams.get('test_fixture') || req.headers['x-roadrescue-test-fixture']);
      if (testFixture === 'eesl') {
        res.writeHead(200, {
          'Content-Type': 'application/json'
        });
        res.end(JSON.stringify({ version: 0.6, elements: [EESL_TEST_FIXTURE] }));
        return;
      }

      if (!checkProxyRateLimit(req)) {
        res.writeHead(429, {
          'Content-Type': 'application/json',
          'Retry-After': '60'
        });
        res.end(JSON.stringify({ error: 'Too many directory lookup requests. Please wait a moment and retry.', condition: 'D', elements: [] }));
        return;
      }

      if (!queryData || !queryData.trim()) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Missing data query parameter' }));
        return;
      }

      // Fast-path: Check proxy memory cache
      if (!bypassCache) {
        const cached = proxyMemoryCache.get(queryData);
        if (cached && (Date.now() - cached.timestamp < PROXY_CACHE_TTL_MS)) {
          console.log(`[OSM Proxy] ⚡ Cache HIT for query (${queryData.length} chars)`);
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=180',
            'X-Proxy-Cache': 'HIT'
          });
          res.end(JSON.stringify(cached.data));
          return;
        }
      }

      const reqId = 'REQ-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();
      console.log(`\n======================================================`);
      console.log(`[OSM Proxy] Request ID: ${reqId}`);
      console.log(`[OSM Proxy] Routing query (${queryData.length} chars) across upstream mirrors (bypassCache: ${bypassCache})...`);

      // ── High-Availability Primary Provider: OpenStreetMap Nominatim POI Engine ──
      const queryContext = parseQueryContext(queryData, urlObj);
      if (queryContext.lat && queryContext.lon && !testFixture) {
        console.log(`[OSM Proxy] Primary Provider: Resolving real-world businesses via OpenStreetMap POI Directory (Nominatim) for "${queryContext.service}" around (${queryContext.lat}, ${queryContext.lon})...`);
        const t0Nom = Date.now();
        try {
          const nominatimElements = await fetchNominatimPoi(queryContext.service, queryContext.lat, queryContext.lon, queryContext.radiusKm, clientAbortController.signal);
          if (nominatimElements && nominatimElements.length > 0) {
            const nomElapsed = Date.now() - t0Nom;
            console.log(`[OSM Proxy] ✓ Retrieved ${nominatimElements.length} genuine real-world businesses via OpenStreetMap POI Directory (Nominatim) in ${nomElapsed}ms.`);
            const payload = {
              version: 0.6,
              generator: "RoadRescue High-Availability Directory (OSM Nominatim)",
              elements: nominatimElements
            };
            if (!bypassCache) {
              proxyMemoryCache.set(queryData, { timestamp: Date.now(), data: payload });
            }
            if (!res.headersSent && !clientAbortController.signal.aborted) {
              res.writeHead(200, {
                'Content-Type': 'application/json',
                'Cache-Control': 'public, max-age=180',
                'X-Overpass-Upstream': 'https://nominatim.openstreetmap.org/search',
                'X-Directory-Provider': 'OpenStreetMap-Nominatim-Engine',
                'X-Request-ID': reqId
              });
              res.end(JSON.stringify(payload));
              return;
            }
          } else {
            console.log(`[OSM Proxy] Primary directory yielded 0 results; cascading to Overpass API mirror cluster...`);
          }
        } catch (nErr) {
          console.warn('[OSM Proxy] Primary directory lookup error, falling back to Overpass mirrors:', nErr.message);
        }
      }

      const overallDeadline = Date.now() + PROXY_OVERALL_DEADLINE_MS;
      const now = Date.now();

      // Sort mirrors: non-cooldown mirrors first, then earliest expiring cooldown mirrors
      const candidates = OVERPASS_ENDPOINTS.slice().sort((a, b) => {
        const cdA = endpointCooldowns.get(a) || 0;
        const cdB = endpointCooldowns.get(b) || 0;
        const isDeadA = cdA > now;
        const isDeadB = cdB > now;
        if (!isDeadA && isDeadB) return -1;
        if (isDeadA && !isDeadB) return 1;
        return cdA - cdB;
      });

      const healthyCount = candidates.filter(ep => (endpointCooldowns.get(ep) || 0) <= now).length;

      let lastError = null;
      let lastStatusCode = 504;

      for (let i = 0; i < candidates.length; i++) {
        if (res.headersSent || clientDisconnected || clientAbortController.signal.aborted) {
          break;
        }

        const remainingOverall = overallDeadline - Date.now();
        if (remainingOverall <= 800) {
          console.warn(`[OSM Proxy] ⏱️ Overall deadline reached (${PROXY_OVERALL_DEADLINE_MS}ms). Halting mirror attempts.`);
          lastError = new Error(`Proxy overall deadline exceeded (${PROXY_OVERALL_DEADLINE_MS}ms)`);
          lastStatusCode = 504;
          break;
        }

        const ep = candidates[i];
        const cd = endpointCooldowns.get(ep) || 0;
        // Skip endpoints in cooldown if healthy alternatives exist
        if (cd > now && healthyCount > 0) {
          console.log(`[OSM Proxy] Skipping mirror ${ep} (in cooldown for ${Math.round((cd - now) / 1000)}s)`);
          continue;
        }

        const mirrorTimeout = Math.min(PER_MIRROR_TIMEOUT_MS, remainingOverall);
        const t0 = Date.now();

        try {
          const mirrorSignal = AbortSignal.any([
            clientAbortController.signal,
            AbortSignal.timeout(mirrorTimeout)
          ]);

          const upstreamRes = await fetch(ep, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'User-Agent': 'RoadRescueSystem/2.0 (contact: support@roadrescue.com)',
              'Accept': 'application/json'
            },
            body: 'data=' + encodeURIComponent(queryData),
            signal: mirrorSignal
          });

          const elapsed = Date.now() - t0;
          console.log(`[OSM Proxy] ---------------------------------------------`);
          console.log(`[OSM Proxy] Request ID: ${reqId}`);
          console.log(`[OSM Proxy] Exact upstream endpoint: ${ep}`);
          console.log(`[OSM Proxy] HTTP response status: ${upstreamRes.status}`);
          console.log(`[OSM Proxy] Response time: ${elapsed}ms`);

          if (upstreamRes.ok) {
            const responseText = await upstreamRes.text();
            let json = null;
            let isValidJson = false;
            try {
              json = JSON.parse(responseText);
              isValidJson = true;
            } catch (pErr) {
              isValidJson = false;
            }
            console.log(`[OSM Proxy] JSON parsing result: ${isValidJson ? 'VALID' : 'INVALID'}`);

            if (isValidJson && json && typeof json === 'object') {
              json.elements = Array.isArray(json.elements) ? json.elements : [];
              const rawCount = json.elements.length;
              let validCoordsCount = 0;
              let within15kmCount = 0;
              const refLat = 13.0827;
              const refLon = 80.2707;
              const maxDistKm = 15;

              json.elements.forEach(el => {
                const lat = (typeof el.lat === 'number') ? el.lat : (el.center && typeof el.center.lat === 'number') ? el.center.lat : null;
                const lon = (typeof el.lon === 'number') ? el.lon : (el.center && typeof el.center.lon === 'number') ? el.center.lon : null;
                if (lat !== null && lon !== null && !isNaN(lat) && !isNaN(lon)) {
                  validCoordsCount++;
                  const dLat = (lat - refLat) * Math.PI / 180;
                  const dLon = (lon - refLon) * Math.PI / 180;
                  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(refLat * Math.PI / 180) * Math.cos(lat * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
                  const d = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                  if (d <= maxDistKm) {
                    within15kmCount++;
                  }
                }
              });

              console.log(`[OSM Proxy] Number of returned elements: ${rawCount}`);
              console.log(`[OSM Proxy] Number of valid elements with coordinates: ${validCoordsCount}`);
              console.log(`[OSM Proxy] Number of results remaining within 15 km: ${within15kmCount}`);

              // Cache successful non-empty results in proxy memory
              if (rawCount > 0 && !bypassCache) {
                proxyMemoryCache.set(queryData, { timestamp: Date.now(), data: json });
              }
              endpointCooldowns.delete(ep); // Mark healthy

              if (!res.headersSent && !clientAbortController.signal.aborted) {
                res.writeHead(200, {
                  'Content-Type': 'application/json',
                  'Cache-Control': (rawCount > 0 && !bypassCache) ? 'public, max-age=180' : 'no-cache, no-store, must-revalidate',
                  'X-Overpass-Upstream': ep,
                  'X-Request-ID': reqId
                });
                res.end(JSON.stringify(json));
                return;
              }
            } else {
              console.warn(`[OSM Proxy] Upstream ${ep} returned HTTP 200 but non-JSON payload (${elapsed}ms). Setting cooldown...`);
              endpointCooldowns.set(ep, Date.now() + ENDPOINT_COOLDOWN_MS);
              lastError = new Error(`Malformed non-JSON from ${ep}`);
              lastStatusCode = 502;
              continue;
            }
          } else {
            console.log(`[OSM Proxy] JSON parsing result: N/A (HTTP ${upstreamRes.status})`);
            console.log(`[OSM Proxy] Number of returned elements: 0`);
            console.log(`[OSM Proxy] Number of valid elements with coordinates: 0`);
            console.log(`[OSM Proxy] Number of results remaining within 15 km: 0`);
            console.warn(`[OSM Proxy] Upstream ${ep} returned HTTP ${upstreamRes.status} (${elapsed}ms). Setting cooldown...`);
            endpointCooldowns.set(ep, Date.now() + ENDPOINT_COOLDOWN_MS);
            lastError = new Error(`HTTP ${upstreamRes.status} from ${ep}`);
            lastStatusCode = (upstreamRes.status === 429) ? 429 : 502;
          }
        } catch (upstreamErr) {
          const elapsed = Date.now() - t0;
          if (clientAbortController.signal.aborted) {
            console.log(`[OSM Proxy] 🔌 Upstream fetch to ${ep} cancelled because client disconnected (${elapsed}ms).`);
            return;
          }
          const isTimeout = upstreamErr.name === 'TimeoutError' || (upstreamErr.message && upstreamErr.message.includes('timeout')) || upstreamErr.name === 'AbortError';
          console.log(`[OSM Proxy] ---------------------------------------------`);
          console.log(`[OSM Proxy] Request ID: ${reqId}`);
          console.log(`[OSM Proxy] Exact upstream endpoint: ${ep}`);
          console.log(`[OSM Proxy] HTTP response status: ${isTimeout ? 'TIMEOUT' : 'ERROR'}`);
          console.log(`[OSM Proxy] Response time: ${elapsed}ms`);
          console.log(`[OSM Proxy] JSON parsing result: FAILED (${upstreamErr.name}: ${upstreamErr.message})`);
          console.log(`[OSM Proxy] Number of returned elements: 0`);
          console.log(`[OSM Proxy] Number of valid elements with coordinates: 0`);
          console.log(`[OSM Proxy] Number of results remaining within 15 km: 0`);
          console.warn(`[OSM Proxy] Upstream ${ep} failed (${upstreamErr.name}: ${upstreamErr.message}) in ${elapsed}ms. Setting cooldown...`);
          endpointCooldowns.set(ep, Date.now() + ENDPOINT_COOLDOWN_MS);
          lastError = upstreamErr;
          lastStatusCode = isTimeout ? 504 : 502;
        }
      }

      // If all upstream mirrors failed or deadline exceeded
      if (!res.headersSent && !clientAbortController.signal.aborted) {
        console.error(`[OSM Proxy] ✗ All upstream mirrors failed (${reqId}). Status: ${lastStatusCode}. Last error: ${lastError ? lastError.message : 'Unknown'}`);
        res.writeHead(lastStatusCode, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Request-ID': reqId
        });
        res.end(JSON.stringify({
          error: 'External OpenStreetMap directory is temporarily unreachable. Directory mirrors are currently busy or unreachable.',
          requestId: reqId,
          condition: 'D',
          elements: []
        }));
      }
    });

    return;
  }

  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

  const safePath = path.normalize(reqPath).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.join(ROOT, safePath);

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    let contentType = MIME_TYPES[ext] || 'application/octet-stream';
    if (filePath.endsWith('manifest.json')) {
      contentType = 'application/manifest+json';
    }

    const headers = {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    };

    if (ext === '.html') {
      applySecurityHeaders(res, true);
    }

    if (filePath.endsWith('sw.js')) {
      headers['Service-Worker-Allowed'] = '/';
    }

    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Road Rescue development server running at http://localhost:${PORT}/`);
  });
}

module.exports = {
  server,
  handleRequest,
  OVERPASS_ENDPOINTS,
  EESL_TEST_FIXTURE,
  proxyMemoryCache,
  endpointCooldowns,
  clearProxyCache,
  clearCooldowns,
  PROXY_OVERALL_DEADLINE_MS,
  PER_MIRROR_TIMEOUT_MS
};
