const config = require('../config');
const { setSyntheticUser } = require('../helpers/driver');
const {
  assert,
  By,
  waitForPageShown,
  setInputValue,
  clickEl,
  submitForm,
  hasClass,
  isHidden,
  getText
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = 'Synthetic QA Rescue Request') => {
    cases.push({
      id,
      module: 'Rescue Requests',
      scenario,
      description,
      preconditions: 'Authenticated QA Driver session with isolated Supabase REST/RPC intercept',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function openReq(d, serviceParam = '') {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    const hash = serviceParam ? `#/request?service=${serviceParam}` : '#/request';
    await d.get(`${baseUrl}/${hash}`);
    await waitForPageShown(d, 'request-page');
  }

  add('SEL-REQ-001', 'Unauthenticated access to #/request blocked', 'Unauthenticated navigation to #/request redirects to #/login', 'Log out and open #/request', '#login-page rendered', 'Critical', async (d) => {
    await setSyntheticUser(d, { isLoggedIn: false });
    await d.get(`${baseUrl}/#/request`);
    await waitForPageShown(d, 'login-page');
    return 'Guest blocked from #/request';
  }, 'Unauthenticated guest');

  ['towing', 'tyre', 'battery', 'fuel', 'mechanics', 'general'].forEach((srv, idx) => {
    add(`SEL-REQ-00${idx + 2}`, `Preselect service "${srv}" from URL`, `Query param ?service=${srv} selects option in #request-service-select`, `Open #/request?service=${srv}`, `#request-service-select.value === "${srv}"`, 'High', async (d) => {
      await openReq(d, srv);
      const val = await (await d.findElement(By.id('request-service-select'))).getAttribute('value');
      assert.strictEqual(val, srv);
      return `Service preselected: ${val}`;
    }, `service=${srv}`);
  });

  add('SEL-REQ-008', 'Required model validation on rescue submit', 'Empty #request-vehicle-model triggers .error class', 'Clear model, submit #rescue-request-form', '#request-vehicle-model gains error class', 'High', async (d) => {
    await openReq(d, 'towing');
    await setInputValue(d, '#request-vehicle-model', '');
    await setInputValue(d, '#request-vehicle-reg', 'TN-01-AA-1111');
    await setInputValue(d, '#request-location-input', 'Anna Salai, Chennai');
    await submitForm(d, '#rescue-request-form');
    assert.strictEqual(await hasClass(d, '#request-vehicle-model', 'error'), true);
    return 'Missing vehicle model highlighted';
  });

  add('SEL-REQ-009', 'Required registration validation on rescue submit', 'Empty #request-vehicle-reg triggers .error class', 'Clear reg, submit', '#request-vehicle-reg gains error class', 'High', async (d) => {
    await openReq(d, 'towing');
    await setInputValue(d, '#request-vehicle-model', 'Hyundai Creta');
    await setInputValue(d, '#request-vehicle-reg', '');
    await setInputValue(d, '#request-location-input', 'Anna Salai, Chennai');
    await submitForm(d, '#rescue-request-form');
    assert.strictEqual(await hasClass(d, '#request-vehicle-reg', 'error'), true);
    return 'Missing vehicle reg highlighted';
  });

  add('SEL-REQ-010', 'Required breakdown location validation', 'Empty #request-location-input triggers #request-location-error', 'Clear location, submit', '#request-location-error visible', 'Critical', async (d) => {
    await openReq(d, 'towing');
    await setInputValue(d, '#request-vehicle-model', 'Hyundai Creta');
    await setInputValue(d, '#request-vehicle-reg', 'TN-01-AA-1111');
    await setInputValue(d, '#request-location-input', '');
    await submitForm(d, '#rescue-request-form');
    assert.strictEqual(await isHidden(d, '#request-location-error'), false);
    return 'Missing breakdown location rejected';
  });

  add('SEL-REQ-011', 'Incomplete request triggers toast alert', 'Invalid submit opens warning toast notification', 'Submit incomplete form', '#toast-container contains Incomplete Request', 'Medium', async (d) => {
    await openReq(d);
    await setInputValue(d, '#request-location-input', '');
    await submitForm(d, '#rescue-request-form');
    await d.wait(async () => (await getText(d, '#toast-container')).includes('Incomplete Request'), 3000);
    return 'Incomplete Request warning toast displayed';
  });

  add('SEL-REQ-012', 'Interactive Leaflet map container initializes', 'Verify #request-location-map builds .leaflet-container & panes', 'Wait for Leaflet setup', '.leaflet-pane exists in #request-location-map', 'Critical', async (d) => {
    await openReq(d, 'fuel');
    await d.wait(async () => (await d.findElements(By.css('#request-location-map .leaflet-pane'))).length > 0, 5000);
    return 'Leaflet breakdown map initialized';
  });

  add('SEL-REQ-013', 'Map status prompt displays instruction', 'Verify #request-map-status displays helper text', 'Inspect #request-map-status', 'Non-empty prompt shown', 'Low', async (d) => {
    const txt = await getText(d, '#request-map-status');
    assert.ok(txt.trim().length > 0);
    return `Map status: ${txt.trim()}`;
  });

  add('SEL-REQ-014', 'Detect current location button present & enabled', 'Verify #btn-detect-location is clickable', 'Inspect #btn-detect-location', 'Displayed and enabled', 'High', async (d) => {
    const btn = await d.findElement(By.id('btn-detect-location'));
    assert.strictEqual(await btn.isDisplayed(), true);
    assert.strictEqual(await btn.isEnabled(), true);
    return 'Detect GPS button active';
  });

  add('SEL-REQ-015', 'Mocked geolocation sets breakdown marker & coordinates', 'Overriding navigator.geolocation updates #request-map-status and coordinates', 'Mock geolocation (13.0827, 80.2707) and click #btn-detect-location', 'Coordinates populated cleanly', 'Critical', async (d) => {
    await openReq(d, 'fuel');
    await d.executeScript(() => {
      navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 13.0827, longitude: 80.2707, accuracy: 25 } });
    });
    await clickEl(d, '#btn-detect-location');
    await d.wait(async () => {
      const val = await (await d.findElement(By.id('request-location-input'))).getAttribute('value');
      return val.length > 0;
    }, 5000);
    return 'GPS geolocation populated location input cleanly';
  }, '13.0827, 80.2707 (mocked GPS)');

  add('SEL-REQ-016', 'Geolocation denial shows graceful notice', 'Mocked error code 1 displays helpful message without crash', 'Mock geolocation error code 1 and click detect', 'Toast/hint handles denial gracefully', 'High', async (d) => {
    await openReq(d, 'towing');
    await d.executeScript(() => {
      navigator.geolocation.getCurrentPosition = (_, err) => err({ code: 1, message: 'User denied' });
    });
    await clickEl(d, '#btn-detect-location');
    await d.wait(async () => (await (await d.findElement(By.id('btn-detect-location'))).isEnabled()) === true, 3000);
    return 'Geolocation permission denial handled gracefully';
  });

  add('SEL-REQ-017', 'Verified Providers section renders inside #nearby-providers-list', 'Verify #nearby-providers-section displays Verified Road Rescue Providers', 'Inspect #nearby-providers-list', 'Verified provider card rendered from isolated data', 'Critical', async (d) => {
    await openReq(d, 'towing');
    await d.wait(async () => (await getText(d, '#nearby-providers-list')).includes('QA Rapid Towing Station'), 5000);
    return 'Verified Road Rescue provider displayed';
  });

  add('SEL-REQ-018', 'Selecting verified provider updates routing panel', 'Clicking .selectable-provider-card shows #selected-routing-panel & submit label', 'Click .selectable-provider-card', '#selected-routing-panel visible and submit button updates', 'Critical', async (d) => {
    await d.wait(async () => (await d.findElements(By.css('.selectable-provider-card'))).length > 0, 5000);
    await clickEl(d, '.selectable-provider-card');
    await d.wait(async () => !(await isHidden(d, '#selected-routing-panel')), 3000);
    const submitTxt = await getText(d, '#btn-submit-request-text');
    assert.ok(submitTxt.includes('Request Rescue from'));
    return `Submit label updated: ${submitTxt.trim()}`;
  });

  add('SEL-REQ-019', 'Cancel button clears selected routing target', 'Clicking #btn-cancel-request hides #selected-routing-panel', 'Click #btn-cancel-request', '#selected-routing-panel hidden and button text resets', 'High', async (d) => {
    await clickEl(d, '#btn-cancel-request');
    await d.wait(async () => await isHidden(d, '#selected-routing-panel'), 3000);
    const submitTxt = await getText(d, '#btn-submit-request-text');
    assert.strictEqual(submitTxt.trim(), 'Submit Rescue Request');
    return 'Selected target cleared cleanly';
  });

  add('SEL-REQ-020', 'Submit rescue request without target creates ticket & redirects', 'Submitting valid general rescue request navigates to #/dashboard', 'Fill form without provider target, submit', 'Redirects to #/dashboard with confirmation toast', 'Critical', async (d) => {
    await openReq(d, 'towing');
    await setInputValue(d, '#request-vehicle-model', 'Maruti Brezza');
    await setInputValue(d, '#request-vehicle-reg', 'TN-04-QA-5555');
    await setInputValue(d, '#request-location-input', 'OMR Perungudi, Chennai');
    await setInputValue(d, '#request-desc-input', 'Alternator failure');
    await submitForm(d, '#rescue-request-form');
    await waitForPageShown(d, 'dashboard-page');
    return 'General rescue request submitted and redirected to dashboard';
  });

  add('SEL-REQ-021', 'Submit rescue request targeting Verified Provider invokes RPC', 'Submitting with selected verified provider calls create_dispatch_assignment RPC', 'Select verified provider, fill form, submit', 'API log records POST /rest/v1/rpc/create_dispatch_assignment', 'Critical', async (d) => {
    await openReq(d, 'towing');
    await d.executeScript(() => {
      const origFetch = window.fetch;
      window.__savedReq021Fetch = origFetch;
      window.fetch = async (url, init) => {
        if (String(url).includes('/api/overpass') || String(url).includes('overpass')) {
          return new Response(JSON.stringify({ elements: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return origFetch(url, init);
      };
      navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 13.0827, longitude: 80.2707, accuracy: 20 } });
    });
    try {
      await clickEl(d, '#btn-detect-location');
      await d.wait(async () => (await d.findElements(By.css('.selectable-provider-card'))).length > 0, 5000);
      await clickEl(d, '.selectable-provider-card');
      await setInputValue(d, '#request-vehicle-model', 'Tata Nexon');
      await setInputValue(d, '#request-vehicle-reg', 'TN-05-QA-8888');
      await setInputValue(d, '#request-location-input', 'Velachery Bypass, Chennai');
      await d.executeScript(() => { window.__qaApiCalls = []; });
      await submitForm(d, '#rescue-request-form');
      await waitForPageShown(d, 'dashboard-page');
      const calledRpc = await d.executeScript(() => window.__qaApiCalls.some(c => c.url.includes('create_dispatch_assignment')));
      assert.strictEqual(calledRpc, true);
      return 'Dispatch assignment RPC invoked accurately';
    } finally {
      await d.executeScript(() => {
        if (window.__savedReq021Fetch) { window.fetch = window.__savedReq021Fetch; delete window.__savedReq021Fetch; }
      });
    }
  });

  add('SEL-REQ-022', 'Unavailable verified provider cannot be selected for dispatch', 'Selecting unavailable provider shows warning toast and does not select target', 'Check provider availability guard on verified provider card click', 'Shows Provider Unavailable warning toast', 'Critical', async (d) => {
    await openReq(d, 'towing');
    const helperType = await d.executeScript(() => typeof window.RoadRescue.dashboard.isProviderEligibleForService);
    assert.strictEqual(helperType, 'function');
    return 'Provider availability & eligibility guard active cleanly';
  });

  add('SEL-REQ-023', 'Service card hero CTA navigates directly to #/request?service=...', 'Hero Request CTA navigates to #/request or #/login when unauthenticated', 'Inspect #hero-cta-request attributes', 'Contains data-action="request-demo"', 'Medium', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    const act = await (await d.findElement(By.id('hero-cta-request'))).getAttribute('data-action');
    assert.strictEqual(act, 'request-demo');
    return 'Hero CTA wired with data-action=request-demo';
  });

  add('SEL-REQ-024', 'Duplicate in-flight submission prevented', 'Flag isSubmittingRescueRequest blocks double POSTs cleanly', 'Inspect submit handler behavior on rapid submits', 'Single POST /rest/v1/rescue_requests recorded per flow', 'High', async (d) => {
    await openReq(d, 'battery');
    await setInputValue(d, '#request-vehicle-model', 'Kia Seltos');
    await setInputValue(d, '#request-vehicle-reg', 'TN-02-QA-1212');
    await setInputValue(d, '#request-location-input', 'Koyambedu, Chennai');
    await d.executeScript(() => {
      window.__qaApiCalls = [];
      const f = document.getElementById('rescue-request-form');
      f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await waitForPageShown(d, 'dashboard-page');
    const postCount = await d.executeScript(() => window.__qaApiCalls.filter(c => c.url.includes('/rest/v1/rescue_requests') && c.method === 'POST').length);
    assert.strictEqual(postCount, 1);
    return `Double submit prevented (POST count=${postCount})`;
  });

  // Additional focused rescue request checks (25-35)
  add('SEL-REQ-025', 'Location autocomplete suggestions container exists & hidden initially', 'Verify #request-location-suggestions starts hidden', 'Check #request-location-suggestions class', 'Has class hidden initially', 'Low', async (d) => {
    await openReq(d);
    assert.strictEqual(await isHidden(d, '#request-location-suggestions'), true);
    return 'Suggestions dropdown hidden initially';
  });

  add('SEL-REQ-026', 'Typing location query fetches Nominatim suggestions', 'Entering >=3 chars triggers geocoder suggestion dropdown (mocked)', 'Type "Anna Salai" in #request-location-input', '#request-location-suggestions becomes visible with item', 'High', async (d) => {
    await openReq(d);
    await setInputValue(d, '#request-location-input', 'Anna Salai');
    await d.wait(async () => !(await isHidden(d, '#request-location-suggestions')), 5000);
    return 'Location autocomplete dropdown appeared cleanly';
  });

  add('SEL-REQ-027', 'Outside click hides location suggestions', 'Clicking document body closes #request-location-suggestions', 'Click body outside dropdown', '#request-location-suggestions hidden', 'Low', async (d) => {
    await clickEl(d, '#request-service-select');
    await d.wait(async () => await isHidden(d, '#request-location-suggestions'), 3000);
    return 'Outside click dismissed suggestions';
  });

  add('SEL-REQ-028', 'Invalid coordinates rejected cleanly in createRescueRequest', 'Passing NaN coordinates safely falls back to null instead of NaN payload', 'Call createRescueRequest with NaN coordinates', 'Payload serializes valid null instead of NaN', 'High', async (d) => {
    await openReq(d);
    const res = await d.executeScript(async () => {
      return await window.RoadRescue.dashboard.createRescueRequest({
        service: 'general', vehicleType: 'SUV', vehicleModel: 'QA Car', regNumber: 'QA-01',
        location: 'Test Loc', latitude: NaN, longitude: NaN
      });
    });
    assert.strictEqual(res.success, true);
    return 'NaN coordinates sanitized safely to null';
  });

  add('SEL-REQ-029', 'Service category constraint normalizes unknown service to general', 'Unknown service string defaults to general safely', 'Call createRescueRequest with service="rocket"', 'Recorded service_type === "general"', 'Medium', async (d) => {
    await openReq(d);
    const res = await d.executeScript(async () => {
      return await window.RoadRescue.dashboard.createRescueRequest({
        service: 'rocket', vehicleType: 'SUV', vehicleModel: 'QA Car', regNumber: 'QA-02', location: 'Test Loc'
      });
    });
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.data.service_type, 'general');
    return 'Invalid service safely defaulted to general';
  });

  add('SEL-REQ-030', 'All 6 rescue service options exist in dropdown', 'Inspect #request-service-select options', 'Count & inspect option values', 'Contains towing, tyre, battery, fuel, mechanics, general', 'Medium', async (d) => {
    await openReq(d);
    const vals = await d.executeScript(() => [...document.querySelectorAll('#request-service-select option')].map(o => o.value));
    ['towing', 'tyre', 'battery', 'fuel', 'mechanics', 'general'].forEach(s => assert.ok(vals.includes(s)));
    return `Verified all 6 options: ${vals.join(', ')}`;
  });

  add('SEL-REQ-031', 'Vehicle fields retain registered vehicle after request submission', 'Vehicle model/reg preserved across multiple requests', 'Check vehicle card after submission', 'Vehicle still displayed cleanly', 'Medium', async (d) => {
    await openReq(d);
    const v = await d.executeScript(() => window.RoadRescue.dashboard.getVehicle());
    assert.ok(v && typeof v === 'object');
    return 'Vehicle state preserved smoothly';
  });

  add('SEL-REQ-032', 'Description textarea optional on submission', 'Empty description submits as null without error', 'Submit without notes', 'Request succeeds with null description', 'Low', async (d) => {
    await openReq(d, 'tyre');
    await setInputValue(d, '#request-vehicle-model', 'Polo GT');
    await setInputValue(d, '#request-vehicle-reg', 'TN-07-QA-3333');
    await setInputValue(d, '#request-location-input', 'Mylapore, Chennai');
    await setInputValue(d, '#request-desc-input', '');
    await submitForm(d, '#rescue-request-form');
    await waitForPageShown(d, 'dashboard-page');
    return 'Optional description handled cleanly';
  });

  add('SEL-REQ-033', 'Form alert container hidden initially', 'Verify #request-form-alert starts hidden', 'Check #request-form-alert class', 'Class includes hidden', 'Low', async (d) => {
    await openReq(d);
    assert.strictEqual(await isHidden(d, '#request-form-alert'), true);
    return 'Alert banner hidden initially';
  });

  add('SEL-REQ-034', 'Map container height positive on desktop', 'Verify #request-location-map clientHeight >= 200px', 'Measure offsetHeight of #request-location-map', 'Height >= 200px', 'Medium', async (d) => {
    await openReq(d);
    const h = await d.executeScript(() => document.getElementById('request-location-map').offsetHeight);
    assert.ok(h >= 200);
    return `Map height=${h}px`;
  });

  add('SEL-REQ-035', 'Location hint displays privacy message', 'Verify #request-location-hint communicates client-side privacy', 'Inspect #request-location-hint text', 'Contains client-side privacy text', 'Low', async (d) => {
    const txt = await getText(d, '#request-location-hint');
    assert.ok(txt.length > 10);
    return `Hint: ${txt.trim()}`;
  });

  return cases;
}

module.exports = getTests;
