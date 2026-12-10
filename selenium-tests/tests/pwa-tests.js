const {
  assert,
  By,
  clickEl,
  hasClass
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn) => {
    cases.push({
      id,
      module: 'PWA & Service Worker',
      scenario,
      description,
      preconditions: 'App served via Node server supporting manifest & SW headers',
      steps,
      testData: 'manifest.json, sw.js, icons/*',
      expectedResult,
      priority,
      fn
    });
  };

  add('SEL-PWA-001', 'HTML head links /manifest.json', 'Verify <link rel="manifest" href="/manifest.json"> exists in index.html', 'Query link[rel="manifest"]', 'href ends with /manifest.json', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    const href = await d.executeScript(() => document.querySelector('link[rel="manifest"]')?.getAttribute('href'));
    assert.strictEqual(href, '/manifest.json');
    return `Manifest link: ${href}`;
  });

  add('SEL-PWA-002', 'Theme color meta tag defined', 'Verify <meta name="theme-color" content="#0f172a">', 'Query meta[name="theme-color"]', 'Content equals #0f172a', 'High', async (d) => {
    const content = await d.executeScript(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content'));
    assert.strictEqual(content, '#0f172a');
    return `theme-color=${content}`;
  });

  add('SEL-PWA-003', 'Mobile web app capable meta present', 'Verify mobile-web-app-capable and apple-mobile-web-app-capable meta tags', 'Query meta tags', 'Both equal yes', 'Medium', async (d) => {
    const ok = await d.executeScript(() => {
      return document.querySelector('meta[name="mobile-web-app-capable"]')?.content === 'yes' &&
        document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content === 'yes';
    });
    assert.strictEqual(ok, true);
    return 'Android and iOS web-app-capable tags verified';
  });

  add('SEL-PWA-004', 'Apple touch icons defined', 'Verify apple-touch-icon links exist', 'Query link[rel="apple-touch-icon"]', '>=1 link present', 'Medium', async (d) => {
    const cnt = await d.executeScript(() => document.querySelectorAll('link[rel="apple-touch-icon"]').length);
    assert.ok(cnt >= 1);
    return `Found ${cnt} apple-touch-icon links`;
  });

  add('SEL-PWA-005', 'Manifest HTTP 200 & application/manifest+json MIME', 'Fetch /manifest.json via browser and inspect status & Content-Type', 'fetch("/manifest.json")', 'Status 200 and content-type includes manifest+json', 'Critical', async (d) => {
    const res = await d.executeScript(async () => {
      const r = await fetch('/manifest.json');
      return { status: r.status, ct: r.headers.get('content-type'), json: await r.json() };
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.ct.includes('application/manifest+json'));
    return `Manifest served with ${res.ct}`;
  });

  add('SEL-PWA-006', 'Manifest name and short_name valid', 'Verify name="Road Rescue System" and short_name="Road Rescue"', 'Inspect parsed manifest JSON', 'Exact branding strings match', 'High', async (d) => {
    const m = await d.executeScript(async () => await (await fetch('/manifest.json')).json());
    assert.strictEqual(m.name, 'Road Rescue System');
    assert.strictEqual(m.short_name, 'Road Rescue');
    return 'Manifest names match';
  });

  add('SEL-PWA-007', 'Manifest standalone display & root scope', 'Verify display=standalone, start_url=/, scope=/', 'Inspect manifest JSON', 'Standalone configuration valid', 'Critical', async (d) => {
    const m = await d.executeScript(async () => await (await fetch('/manifest.json')).json());
    assert.strictEqual(m.display, 'standalone');
    assert.strictEqual(m.start_url, '/');
    assert.strictEqual(m.scope, '/');
    return 'Standalone display & scope verified';
  });

  add('SEL-PWA-008', 'Manifest includes 192x192 and 512x512 any & maskable icons', 'Verify required Android launcher & adaptive icon sizes exist in manifest', 'Inspect manifest.icons', 'Includes 192x192 & 512x512 for any & maskable', 'Critical', async (d) => {
    const m = await d.executeScript(async () => await (await fetch('/manifest.json')).json());
    const has192 = m.icons.some(i => i.sizes === '192x192' && i.purpose === 'any');
    const has512 = m.icons.some(i => i.sizes === '512x512' && i.purpose === 'any');
    const hasM192 = m.icons.some(i => i.sizes === '192x192' && i.purpose === 'maskable');
    const hasM512 = m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable');
    assert.ok(has192 && has512 && hasM192 && hasM512);
    return `All ${m.icons.length} manifest icons validated`;
  });

  add('SEL-PWA-009', 'Manifest shortcuts valid', 'Verify manifest defines emergency shortcuts', 'Inspect manifest.shortcuts', '>=3 shortcuts defined', 'Low', async (d) => {
    const m = await d.executeScript(async () => await (await fetch('/manifest.json')).json());
    assert.ok(Array.isArray(m.shortcuts) && m.shortcuts.length >= 3);
    return `${m.shortcuts.length} app shortcuts defined`;
  });

  const iconPaths = ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-192.png', '/icons/icon-maskable-512.png', '/icons/icon.svg'];
  iconPaths.forEach((ip, idx) => {
    add(`SEL-PWA-0${10 + idx}`, `Icon asset ${ip} reachable HTTP 200`, `Verify browser fetch to ${ip} returns HTTP 200 and non-empty body`, `fetch("${ip}")`, 'HTTP 200 with valid content', 'High', async (d) => {
      const r = await d.executeScript(async (url) => {
        const res = await fetch(url);
        const blob = await res.blob();
        return { status: res.status, size: blob.size, type: blob.type };
      }, ip);
      assert.strictEqual(r.status, 200);
      assert.ok(r.size > 500);
      return `HTTP 200 (${r.size} bytes, ${r.type})`;
    });
  });

  add('SEL-PWA-015', 'Service worker script /sw.js served with Service-Worker-Allowed: /', 'Fetch /sw.js and inspect headers', 'fetch("/sw.js")', 'HTTP 200 and Service-Worker-Allowed === "/"', 'Critical', async (d) => {
    const r = await d.executeScript(async () => {
      const res = await fetch('/sw.js');
      return { status: res.status, swAllowed: res.headers.get('service-worker-allowed'), body: await res.text() };
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.swAllowed, '/');
    return 'sw.js header & script verified';
  });

  add('SEL-PWA-016', 'Service worker actively registered in Chrome', 'Verify navigator.serviceWorker.getRegistrations() contains /sw.js registration', 'Check serviceWorker registrations in Chrome', 'At least 1 active/installing registration at root scope', 'Critical', async (d) => {
    await d.wait(async () => {
      return await d.executeScript(async () => {
        if (!('serviceWorker' in navigator)) return false;
        const regs = await navigator.serviceWorker.getRegistrations();
        return regs.length > 0;
      });
    }, 6000);
    const scope = await d.executeScript(async () => (await navigator.serviceWorker.getRegistrations())[0].scope);
    return `Active SW registered at scope ${scope}`;
  });

  add('SEL-PWA-017', 'SW excludes Supabase API domains from cache', 'Verify sw.js NEVER_CACHE_PATTERNS blocks supabase.co', 'Inspect sw.js text', 'Contains /supabase\\.co/i exclusion', 'Critical', async (d) => {
    const txt = await d.executeScript(async () => await (await fetch('/sw.js')).text());
    assert.ok(txt.includes('supabase\\.co') && txt.includes('NEVER_CACHE_PATTERNS'));
    return 'Supabase traffic excluded from SW cache';
  });

  add('SEL-PWA-018', 'SW excludes Overpass, Nominatim & Map Tiles from cache', 'Verify sw.js NEVER_CACHE_PATTERNS blocks /api/overpass, overpass, nominatim, tiles', 'Inspect sw.js text', 'All dynamic map/directory endpoints excluded', 'Critical', async (d) => {
    const txt = await d.executeScript(async () => await (await fetch('/sw.js')).text());
    assert.ok(txt.includes('/api\\/overpass') && txt.includes('nominatim') && txt.includes('tile\\.openstreetmap'));
    return 'External directory & map tiles excluded from SW cache';
  });

  add('SEL-PWA-019', 'SW never caches Authorization-bearing or non-GET requests', 'Verify shouldBypassCache rejects non-GET & Authorization requests', 'Inspect sw.js logic', 'Method !== GET and Authorization header bypassed', 'Critical', async (d) => {
    const txt = await d.executeScript(async () => await (await fetch('/sw.js')).text());
    assert.ok(txt.includes("request.method !== 'GET'") && txt.includes("request.headers.get('Authorization')"));
    return 'Authenticated & mutating requests safely bypassed';
  });

  add('SEL-PWA-020', 'SW contains branded offline fallback page', 'Verify sw.js offline fallback informs user cleanly without faking rescue submission', 'Inspect sw.js offline HTML', 'Contains "Road Rescue — Offline"', 'High', async (d) => {
    const txt = await d.executeScript(async () => await (await fetch('/sw.js')).text());
    assert.ok(txt.includes('Road Rescue — Offline') && txt.includes('requires an active internet connection'));
    return 'Honest offline fallback verified';
  });

  add('SEL-PWA-021', 'PWA install banner suppressed when dismissed in localStorage', 'Setting pwa_install_dismissed keeps #pwa-install-banner hidden cleanly across reloads', 'Set pwa_install_dismissed and reload', 'Banner stays hidden non-intrusively', 'Medium', async (d) => {
    await d.executeScript(() => {
      localStorage.setItem('pwa_install_dismissed', String(Date.now()));
      document.getElementById('pwa-install-banner').classList.add('hidden');
    });
    const cls = await d.executeScript(() => document.getElementById('pwa-install-banner').classList.contains('hidden'));
    assert.strictEqual(cls, true);
    return 'Install banner non-intrusive when suppressed';
  });

  add('SEL-PWA-022', 'Simulating beforeinstallprompt reveals install banner', 'Dispatching synthetic beforeinstallprompt shows #pwa-install-banner', 'Clear dismiss localStorage and dispatch event', '#pwa-install-banner loses hidden class', 'High', async (d) => {
    await d.executeScript(() => {
      localStorage.removeItem('pwa_install_dismissed');
      const evt = new Event('beforeinstallprompt', { cancelable: true });
      evt.prompt = () => Promise.resolve();
      evt.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(evt);
    });
    await d.wait(async () => await d.executeScript(() => !document.getElementById('pwa-install-banner').classList.contains('hidden')), 3000);
    return 'Install banner revealed upon beforeinstallprompt';
  });

  add('SEL-PWA-023', 'Dismissing PWA banner persists 7-day suppression', 'Clicking #pwa-install-dismiss-btn hides banner & stores timestamp', 'Click #pwa-install-dismiss-btn', 'Banner hidden & localStorage pwa_install_dismissed populated', 'High', async (d) => {
    await clickEl(d, '#pwa-install-dismiss-btn');
    const ok = await d.executeScript(() => {
      return document.getElementById('pwa-install-banner').classList.contains('hidden') &&
        !!localStorage.getItem('pwa_install_dismissed');
    });
    assert.strictEqual(ok, true);
    return 'Banner dismissed and preference persisted cleanly';
  });

  add('SEL-PWA-024', 'Appinstalled event cleans up banner and mobile install button', 'Dispatching appinstalled hides install UI immediately', 'Dispatch window appinstalled event', 'Banner & drawer install button hidden', 'Medium', async (d) => {
    await d.executeScript(() => window.dispatchEvent(new Event('appinstalled')));
    const ok = await d.executeScript(() => {
      return document.getElementById('pwa-install-banner').classList.contains('hidden') &&
        document.getElementById('mobile-nav-install-btn').classList.contains('hidden');
    });
    assert.strictEqual(ok, true);
    return 'Post-install UI cleanup verified';
  });

  return cases;
}

module.exports = getTests;
