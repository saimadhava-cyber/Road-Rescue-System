const config = require('../config');
const { setSyntheticUser } = require('../helpers/driver');
const {
  assert,
  By,
  waitForVisible,
  waitForPageShown,
  clickEl,
  hasClass,
  isHidden,
  getText
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = 'Synthetic QA Driver Session') => {
    cases.push({
      id,
      module: 'Driver Dashboard',
      scenario,
      description,
      preconditions: 'Application served cleanly; synthetic isolated session for authenticated views',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function loginDriverAndOpen(d, route = '#/dashboard') {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/${route}`);
    await waitForPageShown(d, route.includes('history') ? 'history-page' : 'dashboard-page');
  }

  add('SEL-DSH-001', 'Unauthenticated dashboard blocked', 'Navigating to #/dashboard logged out redirects to #/login', 'Clear user and navigate to #/dashboard', '#login-page shown with Sign In Required toast', 'Critical', async (d) => {
    await d.executeScript(() => {
      if (window.RoadRescue?.dashboard) window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
    });
    await d.get(`${baseUrl}/#/dashboard`);
    await waitForPageShown(d, 'login-page');
    return 'Unauthenticated user redirected to #/login';
  }, 'Unauthenticated guest');

  add('SEL-DSH-002', 'Unauthenticated history blocked', 'Navigating to #/history logged out redirects to #/login', 'Navigate to #/history while logged out', '#login-page displayed', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/history`);
    await waitForPageShown(d, 'login-page');
    return 'Unauthenticated history access blocked';
  }, 'Unauthenticated guest');

  add('SEL-DSH-003', 'Authenticated driver enters dashboard', 'Synthetic driver session renders #dashboard-page', 'Set user & navigate #/dashboard', '#dashboard-page visible', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    assert.strictEqual(await isHidden(d, '#dashboard-page'), false);
    return 'Dashboard page displayed';
  });

  add('SEL-DSH-004', 'Welcome greeting shows driver name', 'Greeting heading displays QA Test Driver', 'Inspect #dashboard-welcome-heading', 'Contains QA Test Driver', 'High', async (d) => {
    await loginDriverAndOpen(d);
    const heading = await getText(d, '#dashboard-welcome-heading');
    assert.ok(heading.includes('QA Test Driver'));
    return `Greeting: ${heading.trim()}`;
  });

  add('SEL-DSH-005', 'Header user menu visible when signed in', '#user-menu shown and #header-auth hidden', 'Check header menus', '#user-menu visible, #header-auth hidden', 'High', async (d) => {
    await loginDriverAndOpen(d);
    assert.strictEqual(await isHidden(d, '#user-menu'), false);
    assert.strictEqual(await isHidden(d, '#header-auth'), true);
    return 'Header updated to authenticated state';
  });

  add('SEL-DSH-006', 'User avatar initial populated', '#user-avatar displays first letter Q', 'Inspect #user-avatar', 'Text is Q', 'Low', async (d) => {
    await loginDriverAndOpen(d);
    const av = (await getText(d, '#user-avatar')).trim();
    assert.strictEqual(av, 'Q');
    return `Avatar initial: ${av}`;
  });

  add('SEL-DSH-007', 'Admin items hidden in driver menu', 'Admin dropdown items remain hidden for driver role', 'Inspect .admin-only-item elements', 'All have class hidden', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    const hiddenAll = await d.executeScript(() => [...document.querySelectorAll('.admin-only-item')].every(e => e.classList.contains('hidden')));
    assert.strictEqual(hiddenAll, true);
    return 'Admin menu items isolated from driver';
  });

  add('SEL-DSH-008', 'Provider items hidden in driver menu', 'Provider console menu item remains hidden for driver role', 'Inspect .provider-only-item elements', 'All hidden', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    const hiddenAll = await d.executeScript(() => [...document.querySelectorAll('.provider-only-item')].every(e => e.classList.contains('hidden')));
    assert.strictEqual(hiddenAll, true);
    return 'Provider console item isolated from driver';
  });

  add('SEL-DSH-009', 'Dashboard New Request CTA navigates to #/request', 'Verify #dashboard-cta-new-request routes to request form', 'Click #dashboard-cta-new-request', '#request-page visible', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    await clickEl(d, '#dashboard-cta-new-request');
    await waitForPageShown(d, 'request-page');
    return 'CTA navigated to rescue request page';
  });

  add('SEL-DSH-010', 'Dashboard empty requests state rendered', 'With zero requests, empty feed state displays clearly', 'Inspect #dashboard-requests-feed', 'Empty state message displayed without crash', 'High', async (d) => {
    await loginDriverAndOpen(d);
    const txt = await getText(d, '#dashboard-requests-feed');
    assert.ok(txt.length > 0);
    return 'Empty requests state rendered';
  });

  add('SEL-DSH-011', 'Filter pills All exists and clickable', 'All filter pill activates cleanly', 'Click .filter-pill[data-filter="all"]', 'Has active class', 'Medium', async (d) => {
    await loginDriverAndOpen(d);
    await clickEl(d, '#dashboard-filter-pills .filter-pill[data-filter="all"]');
    const isAct = await d.executeScript(() => document.querySelector('#dashboard-filter-pills .filter-pill[data-filter="all"]').classList.contains('active'));
    assert.strictEqual(isAct, true);
    return 'All filter pill active';
  });

  ['submitted', 'assigned', 'en route', 'resolved', 'cancelled'].forEach((statusName) => {
    add(`SEL-DSH-0${12 + ['submitted', 'assigned', 'en route', 'resolved', 'cancelled'].indexOf(statusName)}`, `Filter pill "${statusName}" interactive`, `Clicking ${statusName} pill marks it active`, `Click [data-filter="${statusName}"]`, `Filter switches to ${statusName}`, 'Medium', async (d) => {
      await loginDriverAndOpen(d);
      const sel = `#dashboard-filter-pills .filter-pill[data-filter="${statusName}"]`;
      await clickEl(d, sel);
      const active = await d.executeScript((s) => document.querySelector(s).classList.contains('active'), sel);
      assert.strictEqual(active, true);
      return `Filter pill "${statusName}" activated`;
    });
  });

  add('SEL-DSH-017', 'Filter pill selection updates aria-pressed state', 'Clicking Resolved updates aria-pressed attribute cleanly', 'Click Resolved filter pill', 'aria-pressed equals true', 'Medium', async (d) => {
    await loginDriverAndOpen(d);
    const sel = '#dashboard-filter-pills .filter-pill[data-filter="resolved"]';
    await clickEl(d, sel);
    const aria = await (await d.findElement(By.css(sel))).getAttribute('aria-pressed');
    await clickEl(d, '#dashboard-filter-pills .filter-pill[data-filter="all"]');
    assert.strictEqual(aria, 'true');
    return 'Filter pill aria-pressed verified and reset to all';
  });

  add('SEL-DSH-018', 'Refresh requests button functional', 'Clicking #btn-refresh-dashboard-requests triggers live refresh toast', 'Click #btn-refresh-dashboard-requests', 'Toast displays Live Refresh notification', 'Medium', async (d) => {
    await loginDriverAndOpen(d);
    await d.executeScript(() => { document.getElementById('toast-container').innerHTML = ''; });
    await clickEl(d, '#btn-refresh-dashboard-requests');
    await d.wait(async () => (await getText(d, '#toast-container')).includes('Live Refresh'), 5000);
    return 'Refresh button triggered live check toast';
  });

  add('SEL-DSH-019', 'History view accessible when logged in', 'Driver can navigate to #/history and see feed', 'Navigate to #/history', '#history-page visible and #history-requests-feed rendered', 'High', async (d) => {
    await loginDriverAndOpen(d, '#/history');
    assert.strictEqual(await isHidden(d, '#history-page'), false);
    const feed = await waitForVisible(d, By.id('history-requests-feed'));
    assert.ok(await feed.isDisplayed());
    return 'Driver history page accessible';
  });

  add('SEL-DSH-020', 'History refresh button triggers toast', 'Click #btn-refresh-history triggers Live Refresh toast', 'Click #btn-refresh-history', 'Toast appears', 'Medium', async (d) => {
    await loginDriverAndOpen(d, '#/history');
    await d.executeScript(() => { document.getElementById('toast-container').innerHTML = ''; });
    await clickEl(d, '#btn-refresh-history');
    await d.wait(async () => (await getText(d, '#toast-container')).includes('Live Refresh'), 5000);
    return 'History refresh toast displayed';
  });

  add('SEL-DSH-021', 'Render synthetic rescue ticket card', 'Injected synthetic ticket renders in #dashboard-requests-feed with Track button', 'Select All filter, create request via mocked REST POST, inspect dashboard', 'Card shows ticket Guindy Industrial Estate', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    await clickEl(d, '#dashboard-filter-pills .filter-pill[data-filter="all"]');
    const res = await d.executeScript(async () => {
      return await window.RoadRescue.dashboard.createRescueRequest({
        service: 'towing',
        vehicleType: 'SUV',
        vehicleModel: '2024 Honda CR-V',
        regNumber: 'TN-01-QA-9999',
        location: 'Guindy Industrial Estate, Chennai',
        description: 'Synthetic QA test breakdown'
      });
    });
    assert.strictEqual(res.success, true, res.error || 'createRescueRequest failed');
    await d.wait(async () => (await getText(d, '#dashboard-requests-feed')).includes('Guindy'), 4000);
    return 'Rescue ticket card rendered with ticket location';
  });

  add('SEL-DSH-022', 'Open request tracking modal from dashboard', 'Clicking .btn-track-request opens #request-details-modal', 'Click .btn-track-request on QA ticket', '#request-details-modal becomes active with stepper', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    await clickEl(d, '#dashboard-filter-pills .filter-pill[data-filter="all"]');
    await d.executeScript(async () => {
      await window.RoadRescue.dashboard.createRescueRequest({
        service: 'battery',
        vehicleType: 'Sedan',
        vehicleModel: 'Hyundai Verna',
        regNumber: 'TN-09-QA-4321',
        location: 'Adyar Signal, Chennai',
        description: 'Dead battery test'
      });
    });
    await d.wait(async () => (await d.findElements(By.css('.btn-track-request'))).length > 0, 4000);
    await clickEl(d, '.btn-track-request');
    await d.wait(async () => await hasClass(d, '#request-details-modal', 'active'), 4000);
    const badge = await getText(d, '#track-modal-ticket-badge');
    assert.ok(badge.length > 0);
    return `Tracking modal opened (${badge.trim()})`;
  });

  add('SEL-DSH-023', 'Tracking modal displays status stepper', 'Verify #track-modal-stepper-container has progress steps', 'Inspect #track-modal-stepper-container', 'Stepper HTML populated', 'High', async (d) => {
    const html = await d.executeScript(() => document.getElementById('track-modal-stepper-container').innerHTML);
    assert.ok(html.length > 20);
    return 'Tracking status stepper populated';
  });

  add('SEL-DSH-024', 'Close tracking modal via Escape key', 'Pressing Escape closes #request-details-modal', 'Dispatch Escape keydown', '#request-details-modal loses active class', 'Medium', async (d) => {
    await d.executeScript(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await d.wait(async () => !(await hasClass(d, '#request-details-modal', 'active')), 3000);
    return 'Tracking modal closed via Escape key';
  });

  add('SEL-DSH-025', 'XSS escaping in rescue request description/location', 'HTML tags in location string are escaped in dashboard feed', 'Create request with <script> location tag and inspect DOM', 'No script/svg injection occurs', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    await d.executeScript(async () => {
      await window.RoadRescue.dashboard.createRescueRequest({
        service: 'tyre',
        vehicleType: 'Sedan',
        vehicleModel: 'City',
        regNumber: 'TN-01-XX-1111',
        location: '<img src=x onerror="window.__dashXss=1">T Nagar',
        description: '<script>window.__dashXss2=1</script>Puncture'
      });
    });
    const xssTriggered = await d.executeScript(() => !!window.__dashXss || !!window.__dashXss2 || !!document.querySelector('#dashboard-requests-feed img'));
    assert.strictEqual(xssTriggered, false);
    return 'Location & description safely escaped in feed cards';
  });

  add('SEL-DSH-026', 'User dropdown open & close', 'Clicking #user-menu-trigger toggles .active on #user-menu-dropdown', 'Click #user-menu-trigger twice', 'Dropdown opens and closes', 'Medium', async (d) => {
    await loginDriverAndOpen(d);
    await clickEl(d, '#user-menu-trigger');
    assert.strictEqual(await hasClass(d, '#user-menu-dropdown', 'active'), true);
    await clickEl(d, '#user-menu-trigger');
    assert.strictEqual(await hasClass(d, '#user-menu-dropdown', 'active'), false);
    return 'User menu dropdown toggled accurately';
  });

  add('SEL-DSH-027', 'Dashboard Logout clears session & navigates away', 'Clicking #dashboard-logout-btn signs out driver and hides #dashboard-page', 'Click #dashboard-logout-btn', 'User loggedOut state restored', 'Critical', async (d) => {
    await loginDriverAndOpen(d);
    await d.executeScript(() => {
      if (window.supabaseClient) {
        window.__origSignOut = window.supabaseClient.auth.signOut;
        window.supabaseClient.auth.signOut = async () => ({ error: null });
      }
    });
    await clickEl(d, '#dashboard-logout-btn');
    await d.wait(async () => {
      const loggedIn = await d.executeScript(() => window.RoadRescue.dashboard.getUser().isLoggedIn);
      return !loggedIn;
    }, 5000);
    await d.executeScript(() => { if (window.__origSignOut) window.supabaseClient.auth.signOut = window.__origSignOut; });
    return 'Driver signed out cleanly';
  });

  add('SEL-DSH-028', 'Session clears localStorage cached user on logout', 'Verify road_rescue_demo_user removed from localStorage after logout', 'Check localStorage after logout', 'road_rescue_demo_user is null', 'High', async (d) => {
    const item = await d.executeScript(() => localStorage.getItem('road_rescue_demo_user'));
    assert.strictEqual(item, null);
    return 'localStorage user cache cleared';
  });

  return cases;
}

module.exports = getTests;
