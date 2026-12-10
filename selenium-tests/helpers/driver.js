const fs = require('fs');
const path = require('path');
const { Builder, By, Key, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const config = require('../config');

async function createDriver(options = {}) {
  const chromeOpts = new chrome.Options();
  if (config.headless) {
    chromeOpts.addArguments('--headless=new');
  }
  chromeOpts.addArguments(
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--window-size=1280,900',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding'
  );

  if (options.mobileEmulation) {
    chromeOpts.setMobileEmulation(options.mobileEmulation);
  }

  const driver = await new Builder()
    .forBrowser('chrome')
    .setChromeOptions(chromeOpts)
    .build();

  await driver.manage().setTimeouts({
    implicit: config.implicitWaitMs,
    pageLoad: config.pageLoadTimeoutMs,
    script: 15000
  });

  return driver;
}

async function waitForVisible(driver, locator, timeout = config.explicitWaitMs) {
  const el = await driver.wait(until.elementLocated(locator), timeout);
  await driver.wait(until.elementIsVisible(el), timeout);
  return el;
}

async function waitForHash(driver, hashPart, timeout = config.explicitWaitMs) {
  await driver.wait(async () => {
    const url = await driver.getCurrentUrl();
    return url.toLowerCase().includes(hashPart.toLowerCase());
  }, timeout, `Timed out waiting for hash containing ${hashPart}`);
}

async function waitForPageShown(driver, pageId, timeout = config.explicitWaitMs) {
  await driver.wait(async () => {
    return await driver.executeScript((id) => {
      const el = document.getElementById(id);
      if (!el || el.classList.contains('hidden')) return false;
      const st = window.getComputedStyle(el);
      return st.display !== 'none' && parseFloat(st.opacity) > 0.1;
    }, pageId);
  }, timeout, `Timed out waiting for page #${pageId} to be shown`);
}

async function resetAppState(driver, baseUrl) {
  await driver.executeScript(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch (_) {}
    if (window.RoadRescue && window.RoadRescue.dashboard && typeof window.RoadRescue.dashboard.setUser === 'function') {
      window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
    }
    if (window.RoadRescue && window.RoadRescue.modal && typeof window.RoadRescue.modal.closeAll === 'function') {
      window.RoadRescue.modal.closeAll();
    }
  });
  await driver.get(`${baseUrl}/#/portal-select`);
  await waitForPageShown(driver, 'portal-select-page');
}

async function installIsolatedFetchMock(driver) {
  await driver.executeScript(() => {
    if (window.__qaFetchInstalled) return;
    window.__qaFetchInstalled = true;
    const origFetch = window.fetch.bind(window);
    window.__qaApiCalls = [];
    window.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = (init && init.method) || (input && input.method) || 'GET';
      window.__qaApiCalls.push({ url, method, ts: Date.now() });

      // Intercept external Supabase calls cleanly in isolated UI tests so zero production DB writes occur
      if (url.includes('supabase.co/rest/v1/vehicles')) {
        if (method === 'POST') {
          let body = {};
          try { body = JSON.parse(init.body || '{}'); } catch (_) {}
          const rec = Array.isArray(body) ? body[0] : body;
          return new Response(JSON.stringify(Object.assign({
            id: 'veh-qa-001',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }, rec)), { status: 201, headers: { 'Content-Type': 'application/json' } });
        }
        if (method === 'PATCH') {
          let body = {};
          try { body = JSON.parse(init.body || '{}'); } catch (_) {}
          return new Response(JSON.stringify(Object.assign({
            id: 'veh-qa-001',
            user_id: '11111111-1111-4111-8111-111111111111',
            is_primary: true,
            updated_at: new Date().toISOString()
          }, body)), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (url.includes('supabase.co/rest/v1/rescue_requests')) {
        if (method === 'POST') {
          let body = {};
          try { body = JSON.parse(init.body || '{}'); } catch (_) {}
          const rec = Array.isArray(body) ? body[0] : body;
          return new Response(JSON.stringify(Object.assign({
            id: 'req-qa-001',
            request_number: 'RR-QA-1001',
            status: 'Submitted',
            created_at: new Date().toISOString()
          }, rec)), { status: 201, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (url.includes('supabase.co/rest/v1/service_providers')) {
        if ((url.includes('osm_id=eq.') || url.includes('osm_id=ilike.')) && !url.includes('9990001')) {
          return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify([
          {
            id: '33333333-3333-4333-8333-333333333333',
            name: 'QA Rapid Towing Station',
            phone: '+919876500001',
            service_types: ['towing', 'tyre', 'battery', 'fuel', 'mechanics', 'general'],
            latitude: 13.085,
            longitude: 80.275,
            address: 'Mount Road, Chennai',
            is_available: true,
            rating: 4.9,
            osm_id: 'node/9990001'
          }
        ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (url.includes('supabase.co/rest/v1/provider_applications')) {
        return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (url.includes('supabase.co/rest/v1/dispatch_assignments')) {
        return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (url.includes('supabase.co/rest/v1/rpc/')) {
        return new Response(JSON.stringify({ success: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (url.includes('nominatim.openstreetmap.org/reverse')) {
        return new Response(JSON.stringify({
          display_name: 'Anna Salai, Chennai, Tamil Nadu 600002, India'
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      if (url.includes('nominatim.openstreetmap.org')) {
        return new Response(JSON.stringify([
          { display_name: 'Anna Salai, Chennai, Tamil Nadu, India', lat: '13.0604', lon: '80.2496' }
        ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }

      return origFetch(input, init);
    };
  });
}

async function setSyntheticUser(driver, userObj) {
  await installIsolatedFetchMock(driver);
  await driver.executeScript((u) => {
    if (window.supabaseClient && window.supabaseClient.auth) {
      if (!window.__origGetSession) {
        window.__origGetSession = window.supabaseClient.auth.getSession.bind(window.supabaseClient.auth);
      }
      if (!window.__origSignOutAuth) {
        window.__origSignOutAuth = window.supabaseClient.auth.signOut.bind(window.supabaseClient.auth);
      }
      if (u && u.isLoggedIn) {
        window.supabaseClient.auth.getSession = async () => ({
          data: { session: { user: { id: u.id, email: u.email, user_metadata: { full_name: u.name, role: u.role } } } },
          error: null
        });
        window.supabaseClient.auth.signOut = async () => {
          window.supabaseClient.auth.getSession = window.__origGetSession;
          return { error: null };
        };
      } else {
        window.supabaseClient.auth.getSession = window.__origGetSession;
      }
    }
    if (window.RoadRescue && window.RoadRescue.auth) {
      if (!window.__origVerifyProfile && typeof window.RoadRescue.auth.verifyAndSyncProfile === 'function') {
        window.__origVerifyProfile = window.RoadRescue.auth.verifyAndSyncProfile;
      }
      if (u && u.isLoggedIn) {
        window.RoadRescue.auth.verifyAndSyncProfile = async () => u;
      } else if (window.__origVerifyProfile) {
        window.RoadRescue.auth.verifyAndSyncProfile = window.__origVerifyProfile;
      }
    }
    if (window.RoadRescue && window.RoadRescue.dashboard) {
      window.RoadRescue.dashboard.setUser(u);
    }
  }, userObj);
}

async function captureFailureScreenshot(driver, testId) {
  try {
    fs.mkdirSync(config.screenshotsDir, { recursive: true });
    const safeName = String(testId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const filePath = path.join(config.screenshotsDir, `${safeName}.png`);
    const b64 = await driver.takeScreenshot();
    fs.writeFileSync(filePath, b64, 'base64');
    return path.relative(path.resolve(__dirname, '..'), filePath).replace(/\\/g, '/');
  } catch (_) {
    return '';
  }
}

module.exports = {
  By,
  Key,
  until,
  createDriver,
  waitForVisible,
  waitForHash,
  waitForPageShown,
  resetAppState,
  installIsolatedFetchMock,
  setSyntheticUser,
  captureFailureScreenshot
};
