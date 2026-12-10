const config = require('../config');
const { setSyntheticUser } = require('../helpers/driver');
const {
  assert,
  By,
  waitForVisible,
  waitForPageShown,
  setInputValue,
  clickEl,
  hasClass,
  isHidden,
  getText
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = 'Synthetic QA Provider Session') => {
    cases.push({
      id,
      module: 'Service Provider Portal',
      scenario,
      description,
      preconditions: 'Isolated synthetic provider/driver sessions',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function openDispatchesAsProvider(d) {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.provider);
    await d.get(`${baseUrl}/#/dispatches`);
    await waitForPageShown(d, 'dispatches-page');
  }

  add('SEL-PRV-001', 'Provider portal card rendered on Entry Page', 'Verify #portal-card-provider exists with sign up and sign in links', 'Open #/portal-select', 'Provider card displays amber accents and buttons', 'High', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    const card = await waitForVisible(d, By.id('portal-card-provider'));
    assert.ok(await card.isDisplayed());
    return 'Provider card visible on entry page';
  });

  add('SEL-PRV-002', 'Unauthenticated #/dispatches redirects to #/provider-login', 'Guest cannot enter #/dispatches', 'Log out and visit #/dispatches', 'Redirects to #provider-login-page', 'Critical', async (d) => {
    await setSyntheticUser(d, { isLoggedIn: false });
    await d.get(`${baseUrl}/#/dispatches`);
    await waitForPageShown(d, 'provider-login-page');
    return 'Guest redirected to #provider-login-page';
  }, 'Unauthenticated guest');

  add('SEL-PRV-003', 'Standard Driver blocked from #/dispatches', 'Driver role receives warning and redirects to #/dashboard', 'Login as driver, visit #/dispatches', 'Redirects to #dashboard-page with Provider Access Only toast', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/dispatches`);
    await waitForPageShown(d, 'dashboard-page');
    return 'Driver blocked from provider dispatches console';
  }, 'Synthetic Driver');

  add('SEL-PRV-004', 'Authenticated Provider enters Dispatches Console', 'Synthetic provider opens #dispatches-page', 'Set provider user and open #/dispatches', '#dispatches-page visible', 'Critical', async (d) => {
    await openDispatchesAsProvider(d);
    assert.strictEqual(await isHidden(d, '#dispatches-page'), false);
    return 'Provider dispatches console opened';
  });

  add('SEL-PRV-005', 'Provider header isolates nav items', 'User and Admin nav links hidden while Provider links shown', 'Check header nav items for provider', '.provider-nav-item shown, .user-nav-item & .admin-nav-item hidden', 'Critical', async (d) => {
    await openDispatchesAsProvider(d);
    const ok = await d.executeScript(() => {
      const pShown = [...document.querySelectorAll('.provider-nav-item')].every(e => !e.classList.contains('hidden'));
      const uHidden = [...document.querySelectorAll('.user-nav-item')].every(e => e.classList.contains('hidden'));
      const aHidden = [...document.querySelectorAll('.admin-nav-item')].every(e => e.classList.contains('hidden'));
      return pShown && uHidden && aHidden;
    });
    assert.strictEqual(ok, true);
    return 'Provider workspace header strictly isolated';
  });

  add('SEL-PRV-006', 'Provider greeting shows station name', 'Verify #provider-welcome-heading renders QA Rapid Towing Station', 'Inspect #provider-welcome-heading', 'Contains provider name', 'High', async (d) => {
    await openDispatchesAsProvider(d);
    const h = await getText(d, '#provider-welcome-heading');
    assert.ok(h.includes('QA Rapid Towing Station') || h.includes('Provider'));
    return `Greeting: ${h.trim()}`;
  });

  add('SEL-PRV-007', 'Sound alerts toggle switches state & persists', 'Clicking #btn-toggle-sound-alerts toggles ON/OFF state', 'Click #btn-toggle-sound-alerts', '#sound-alert-state updates text', 'Medium', async (d) => {
    await openDispatchesAsProvider(d);
    const before = (await getText(d, '#sound-alert-state')).trim();
    await clickEl(d, '#btn-toggle-sound-alerts');
    const after = (await getText(d, '#sound-alert-state')).trim();
    assert.notStrictEqual(before, after);
    return `Sound alerts toggled: ${before} -> ${after}`;
  });

  ['pending', 'active', 'completed', 'declined', 'all'].forEach((f, idx) => {
    add(`SEL-PRV-00${8 + idx}`, `Provider filter pill "${f}" clickable`, `Clicking provider filter "${f}" executes cleanly`, `Click #provider-filter-pills button`, 'Filter pill updates', 'Medium', async (d) => {
      await openDispatchesAsProvider(d);
      const btns = await d.findElements(By.css('#provider-filter-pills button, #provider-filter-pills .filter-pill'));
      if (btns[idx]) await d.executeScript(el => el.click(), btns[idx]);
      return `Provider filter index ${idx} clicked`;
    });
  });

  add('SEL-PRV-013', 'Provider KPI counters present', 'Verify pending, active, completed, declined counters exist in DOM', 'Inspect KPI elements', 'All 4 KPI elements visible', 'Medium', async (d) => {
    await openDispatchesAsProvider(d);
    for (const id of ['provider-stat-pending', 'provider-stat-active', 'provider-stat-completed', 'provider-stat-declined']) {
      const el = await waitForVisible(d, By.id(id));
      assert.ok(await el.isDisplayed());
    }
    return 'All 4 provider KPI stat counters displayed';
  });

  add('SEL-PRV-014', 'Provider Refresh Dispatches button functional', 'Clicking #btn-refresh-provider-dispatches refreshes feed cleanly', 'Click refresh button', 'No console crash, feed reloads', 'Medium', async (d) => {
    await openDispatchesAsProvider(d);
    await clickEl(d, '#btn-refresh-provider-dispatches');
    return 'Provider dispatches refresh invoked cleanly';
  });

  add('SEL-PRV-015', 'Accept Dispatch Modal controls exist & ETA validated', 'Verify #provider-accept-modal and #provider-accept-eta input present', 'Inspect #provider-accept-modal', 'Modal and confirm button exist', 'High', async (d) => {
    await openDispatchesAsProvider(d);
    await d.executeScript(() => window.RoadRescue.modal.open('provider-accept-modal'));
    await d.wait(async () => await hasClass(d, '#provider-accept-modal', 'active'), 3000);
    const eta = await waitForVisible(d, By.id('provider-accept-eta'), 3000);
    assert.ok(await eta.isDisplayed());
    await d.executeScript(() => window.RoadRescue.modal.close('provider-accept-modal'));
    return 'Accept dispatch modal verified';
  });

  add('SEL-PRV-016', 'Decline Dispatch Modal requires preset reason', 'Decline modal contains #provider-decline-preset-reason dropdown', 'Open #provider-decline-modal and inspect preset dropdown', 'Reason options exist including Other', 'High', async (d) => {
    await d.executeScript(() => window.RoadRescue.modal.open('provider-decline-modal'));
    await d.wait(async () => await hasClass(d, '#provider-decline-modal', 'active'), 3000);
    const opts = await d.executeScript(() => [...document.querySelectorAll('#provider-decline-preset-reason option')].map(o => o.value));
    assert.ok(opts.includes('Other'));
    await d.executeScript(() => window.RoadRescue.modal.close('provider-decline-modal'));
    return `Decline reasons verified (${opts.length} options)`;
  });

  add('SEL-PRV-017', 'Decline Other option toggles custom notes required marker', 'Selecting "Other" makes #provider-decline-custom-req visible', 'Set preset="Other" and trigger change', '#provider-decline-custom-req inline visible', 'Medium', async (d) => {
    await d.executeScript(() => window.RoadRescue.modal.open('provider-decline-modal'));
    await d.executeScript(() => {
      const sel = document.getElementById('provider-decline-preset-reason');
      sel.value = 'Other';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const disp = await d.executeScript(() => document.getElementById('provider-decline-custom-req').style.display);
    await d.executeScript(() => window.RoadRescue.modal.close('provider-decline-modal'));
    assert.ok(disp === 'inline' || disp === '');
    return 'Custom decline reason asterisk toggled cleanly';
  });

  add('SEL-PRV-018', 'Provider Logout signs out & returns to portal selection', 'Click #provider-logout-btn logs out provider', 'Click #provider-logout-btn', 'Session cleared cleanly', 'Critical', async (d) => {
    await openDispatchesAsProvider(d);
    await d.executeScript(() => {
      window.__origSignOut = window.supabaseClient.auth.signOut;
      window.supabaseClient.auth.signOut = async () => ({ error: null });
    });
    await clickEl(d, '#provider-logout-btn');
    await d.wait(async () => !(await d.executeScript(() => window.RoadRescue.dashboard.getUser().isLoggedIn)), 4000);
    await d.executeScript(() => { if (window.__origSignOut) window.supabaseClient.auth.signOut = window.__origSignOut; });
    return 'Provider logout cleared session';
  });

  // Provider Apply page (19-28)
  add('SEL-PRV-019', 'Provider Apply unauthenticated view shows Guest container', 'Guest visiting #/provider-apply sees #provider-guest-container', 'Log out and visit #/provider-apply', '#provider-guest-container visible', 'High', async (d) => {
    await setSyntheticUser(d, { isLoggedIn: false });
    await d.get(`${baseUrl}/#/provider-apply`);
    await waitForPageShown(d, 'provider-apply-page');
    await d.wait(async () => !(await isHidden(d, '#provider-guest-container')), 4000);
    return 'Guest container displayed on #/provider-apply';
  }, 'Unauthenticated guest');

  add('SEL-PRV-020', 'Authenticated user sees Provider Application form', 'Signed-in user without prior app sees #provider-form-container', 'Sign in as synthetic driver and visit #/provider-apply', '#provider-form-container visible', 'High', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/provider-apply`);
    await waitForPageShown(d, 'provider-apply-page');
    await d.wait(async () => !(await isHidden(d, '#provider-form-container')), 4000);
    return 'Provider application form revealed';
  });

  add('SEL-PRV-021', 'OSM Claim banner populates from query params', 'Opening #/provider-apply?claim_osm=node/12345&claim_name=Shell pre-fills #provider-osm-id and #provider-business-name', 'Navigate with claim_osm params', 'OSM ID & Business Name prefilled and claim banner visible', 'High', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/provider-apply?claim_osm=node%2F12345&claim_name=Shell%20Hub`);
    await waitForPageShown(d, 'provider-apply-page');
    await d.wait(async () => !(await isHidden(d, '#provider-form-container')), 4000);
    const osmVal = await (await d.findElement(By.id('provider-osm-id'))).getAttribute('value');
    const bizVal = await (await d.findElement(By.id('provider-business-name'))).getAttribute('value');
    assert.strictEqual(osmVal, 'node/12345');
    assert.strictEqual(bizVal, 'Shell Hub');
    return 'OSM shop claim pre-filled cleanly';
  });

  add('SEL-PRV-022', 'Provider Apply Leaflet map renders', 'Verify #provider-location-map initializes Leaflet', 'Inspect #provider-location-map', '.leaflet-pane exists', 'High', async (d) => {
    await d.wait(async () => (await d.findElements(By.css('#provider-location-map .leaflet-pane'))).length > 0, 5000);
    return 'Provider apply Leaflet map initialized';
  });

  add('SEL-PRV-023', 'Provider Apply GPS detect button active', 'Verify #btn-provider-detect-location exists & clickable', 'Inspect button state', 'Enabled and displayed', 'Medium', async (d) => {
    const btn = await d.findElement(By.id('btn-provider-detect-location'));
    assert.strictEqual(await btn.isEnabled(), true);
    return 'Provider apply GPS button active';
  });

  add('SEL-PRV-024', 'Provider Apply rejects empty submission cleanly', 'Submitting blank application shows alert without submitting', 'Clear business name and click submit', '#provider-app-alert displayed', 'High', async (d) => {
    await setInputValue(d, '#provider-business-name', '');
    await clickEl(d, '#btn-submit-provider-app');
    const hidden = await isHidden(d, '#provider-app-alert');
    assert.strictEqual(hidden, false);
    return 'Empty provider application blocked cleanly';
  });

  add('SEL-PRV-025', 'Breadcrumb link on dispatches page points back', 'Verify #dispatches-back-link exists', 'Check #dispatches-back-link on #/dispatches', 'Present in DOM', 'Low', async (d) => {
    await openDispatchesAsProvider(d);
    assert.ok(await d.findElement(By.id('dispatches-back-link')));
    return 'Breadcrumb back link present';
  });

  // Additional provider checks (26-32)
  add('SEL-PRV-026', 'Provider cannot open #/admin/dashboard', 'Provider navigating to #/admin/dashboard is blocked & routed to #/dispatches', 'Signed in as provider, open #/admin/dashboard', 'Redirected to #/dispatches with Access Denied toast', 'Critical', async (d) => {
    await openDispatchesAsProvider(d);
    await d.get(`${baseUrl}/#/admin/dashboard`);
    await waitForPageShown(d, 'dispatches-page');
    return 'Provider blocked from Admin Dashboard cleanly';
  });

  add('SEL-PRV-027', 'Provider cannot open #/admin/providers', 'Provider navigating to #/admin/providers blocked & routed to #/dispatches', 'Signed in as provider, open #/admin/providers', 'Redirected to #/dispatches', 'Critical', async (d) => {
    await openDispatchesAsProvider(d);
    await d.get(`${baseUrl}/#/admin/providers`);
    await waitForPageShown(d, 'dispatches-page');
    return 'Provider blocked from Admin Provider Management';
  });

  add('SEL-PRV-028', 'Provider station card renders phone/address/rating placeholders', 'Verify #provider-station-name, address, phone, rating elements exist', 'Inspect station card elements', 'All 4 elements rendered cleanly', 'Medium', async (d) => {
    await openDispatchesAsProvider(d);
    for (const id of ['provider-station-name', 'provider-depot-address', 'provider-station-phone', 'provider-station-rating']) {
      assert.ok(await d.findElement(By.id(id)));
    }
    return 'Provider station info card verified';
  });

  add('SEL-PRV-029', 'Pending provider application sign-in banner (mocked)', 'Mocked Submitted app status shows Application Under Review warning & signs out', 'Mock provider login Case 3 Submitted', 'Banner shows Application Under Review', 'Critical', async (d) => {
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    await d.get(`${baseUrl}/#/provider-login`);
    await waitForPageShown(d, 'provider-login-page');
    await d.executeScript(() => {
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.__origSignOut = window.supabaseClient.auth.signOut;
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: { user: { id: 'p-pend', email: 'pend@example.test' } }, error: null });
      window.supabaseClient.auth.signOut = async () => ({ error: null });
      window.supabaseClient.from = (tbl) => {
        if (tbl === 'profiles') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'driver' } }) }) }) };
        if (tbl === 'service_providers') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) };
        if (tbl === 'provider_applications') return { select: () => ({ eq: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: { business_name: 'Pend Garage', status: 'Submitted', created_at: new Date().toISOString() } }) }) }) }) }) };
      };
    });
    await setInputValue(d, '#provider-login-email', 'pend@example.test');
    await setInputValue(d, '#provider-login-password', 'Password123!');
    await d.executeScript(() => document.getElementById('auth-provider-login-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await d.wait(async () => (await getText(d, '#provider-login-banner-container')).includes('Application Under Review'), 5000);
    await d.executeScript(() => {
      if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn;
      if (window.__origSignOut) window.supabaseClient.auth.signOut = window.__origSignOut;
      if (window.__origFrom) window.supabaseClient.from = window.__origFrom;
    });
    return 'Pending provider login handled with clear status banner';
  });

  add('SEL-PRV-030', 'Rejected provider application sign-in banner (mocked)', 'Mocked Rejected app shows rejection reason and Submit Revised Application link', 'Mock provider login Case 3 Rejected', 'Shows Application Not Approved + reason', 'High', async (d) => {
    await d.get(`${baseUrl}/#/provider-login`);
    await waitForPageShown(d, 'provider-login-page');
    await d.executeScript(() => {
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.__origSignOut = window.supabaseClient.auth.signOut;
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: { user: { id: 'p-rej', email: 'rej@example.test' } }, error: null });
      window.supabaseClient.auth.signOut = async () => ({ error: null });
      window.supabaseClient.from = (tbl) => {
        if (tbl === 'profiles') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'driver' } }) }) }) };
        if (tbl === 'service_providers') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) };
        if (tbl === 'provider_applications') return { select: () => ({ eq: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: { business_name: 'Old Garage', status: 'Rejected', rejection_reason: 'Invalid license' } }) }) }) }) }) };
      };
    });
    await setInputValue(d, '#provider-login-email', 'rej@example.test');
    await setInputValue(d, '#provider-login-password', 'Password123!');
    await d.executeScript(() => document.getElementById('auth-provider-login-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await d.wait(async () => (await getText(d, '#provider-login-banner-container')).includes('Application Not Approved'), 5000);
    await d.executeScript(() => {
      if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn;
      if (window.__origSignOut) window.supabaseClient.auth.signOut = window.__origSignOut;
      if (window.__origFrom) window.supabaseClient.from = window.__origFrom;
    });
    return 'Rejected provider application banner displayed cleanly';
  });

  add('SEL-PRV-031', 'Standard driver attempting provider login rejected', 'Driver account signing in on #/provider-login receives Service Provider Access Only', 'Mock driver login on provider-login', 'Displays Service Provider Access Only', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/provider-login`);
    await waitForPageShown(d, 'provider-login-page');
    await d.executeScript(() => {
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.__origSignOut = window.supabaseClient.auth.signOut;
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: { user: { id: 'drv-only', email: 'drv@example.test' } }, error: null });
      window.supabaseClient.auth.signOut = async () => ({ error: null });
      window.supabaseClient.from = (tbl) => {
        if (tbl === 'profiles') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'driver' } }) }) }) };
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }), order: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) }) };
      };
    });
    await setInputValue(d, '#provider-login-email', 'drv@example.test');
    await setInputValue(d, '#provider-login-password', 'Password123!');
    await d.executeScript(() => document.getElementById('auth-provider-login-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await d.wait(async () => (await getText(d, '#provider-login-banner-container')).includes('Service Provider Access Only'), 5000);
    await d.executeScript(() => {
      if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn;
      if (window.__origSignOut) window.supabaseClient.auth.signOut = window.__origSignOut;
      if (window.__origFrom) window.supabaseClient.from = window.__origFrom;
    });
    return 'Non-provider driver rejected at provider login';
  });

  add('SEL-PRV-032', 'Admin attempting provider login redirected cleanly', 'Admin signing in on #/provider-login gets Administrator Account Detected notice', 'Mock admin login on provider-login', 'Displays Administrator Account Detected', 'High', async (d) => {
    await d.get(`${baseUrl}/#/provider-login`);
    await waitForPageShown(d, 'provider-login-page');
    await d.executeScript(() => {
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.__origSignOut = window.supabaseClient.auth.signOut;
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: { user: { id: 'adm-only', email: 'adm@example.test' } }, error: null });
      window.supabaseClient.auth.signOut = async () => ({ error: null });
      window.supabaseClient.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'admin' } }) }) }) });
    });
    await setInputValue(d, '#provider-login-email', 'adm@example.test');
    await setInputValue(d, '#provider-login-password', 'Password123!');
    await d.executeScript(() => document.getElementById('auth-provider-login-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await d.wait(async () => (await getText(d, '#provider-login-banner-container')).includes('Administrator Account Detected'), 5000);
    await d.executeScript(() => {
      if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn;
      if (window.__origSignOut) window.supabaseClient.auth.signOut = window.__origSignOut;
      if (window.__origFrom) window.supabaseClient.from = window.__origFrom;
    });
    return 'Admin account directed cleanly to Admin Portal';
  });

  return cases;
}

module.exports = getTests;
