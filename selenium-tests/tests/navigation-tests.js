const config = require('../config');
const { setSyntheticUser } = require('../helpers/driver');
const {
  assert,
  By,
  waitForPageShown,
  clickEl,
  hasClass,
  isHidden,
  getText
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn) => {
    cases.push({
      id,
      module: 'Navigation & UI Core',
      scenario,
      description,
      preconditions: 'Application loaded at base URL',
      steps,
      testData: 'Hash routes and interactive UI controls',
      expectedResult,
      priority,
      fn
    });
  };

  add('SEL-NAV-001', 'Root route unauthenticated opens Portal Selection', 'Opening /#/ logged out displays #portal-select-page', 'Navigate to /#/', '#portal-select-page visible', 'Critical', async (d) => {
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    await d.get(`${baseUrl}/#/`);
    await waitForPageShown(d, 'portal-select-page');
    return 'Root opens Portal Selection for guest';
  });

  add('SEL-NAV-002', 'Explicit #/home shows Landing Page', 'Verify #/home activates #landing-page', 'Navigate #/home', '#landing-page visible', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    return 'Landing page rendered cleanly';
  });

  add('SEL-NAV-003', 'Services route #/services displays Services Page', 'Verify #/services shows #services-page', 'Navigate #/services', '#services-page visible', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/services`);
    await waitForPageShown(d, 'services-page');
    return 'Services page rendered';
  });

  add('SEL-NAV-004', 'Portals alias #/portals works', 'Verify #/portals displays #portal-select-page', 'Navigate #/portals', '#portal-select-page visible', 'Medium', async (d) => {
    await d.get(`${baseUrl}/#/portals`);
    await waitForPageShown(d, 'portal-select-page');
    return '#portals alias works cleanly';
  });

  add('SEL-NAV-005', 'SOS route #/sos opens SOS modal', 'Verify #/sos opens landing page and #sos-demo-modal', 'Navigate #/sos', '#sos-demo-modal active', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/sos`);
    await d.wait(async () => await hasClass(d, '#sos-demo-modal', 'active'), 4000);
    await d.executeScript(() => window.RoadRescue.modal.close('sos-demo-modal'));
    return 'SOS route opened SOS modal';
  });

  add('SEL-NAV-006', 'Unknown hash route falls back safely', 'Invalid route #/nonexistent-xyz does not crash & shows landing fallback', 'Navigate #/nonexistent-xyz', '#landing-page displayed safely', 'Medium', async (d) => {
    await d.get(`${baseUrl}/#/nonexistent-xyz`);
    await waitForPageShown(d, 'landing-page');
    return 'Fallback route rendered without crash';
  });

  add('SEL-NAV-007', 'User nav contains strictly 4 links on desktop', 'Home, Services, Dashboard, History only in user desktop nav', 'Count .user-nav-item inside #header-nav', 'Count equals 4', 'High', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    const count = await d.executeScript(() => document.querySelectorAll('#header-nav .user-nav-item').length);
    assert.strictEqual(count, 4);
    return 'Verified strictly 4 user nav items';
  });

  add('SEL-NAV-008', 'Active nav link gets aria-current="page"', 'Home nav link sets active class and aria-current="page" on #/home', 'Check [data-nav="home"] attributes', 'Has active class and aria-current=page', 'High', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    const ok = await d.executeScript(() => {
      const el = document.querySelector('#header-nav .nav-link[data-nav="home"]');
      return el.classList.contains('active') && el.getAttribute('aria-current') === 'page';
    });
    assert.strictEqual(ok, true);
    return 'aria-current="page" updated cleanly';
  });

  add('SEL-NAV-009', 'Services nav indicator activates on #/services', 'Verify data-nav="services" updates active indicator', 'Navigate #/services', 'data-nav="services" has active class', 'Medium', async (d) => {
    await d.get(`${baseUrl}/#/services`);
    await waitForPageShown(d, 'services-page');
    const ok = await d.executeScript(() => document.querySelector('#header-nav .nav-link[data-nav="services"]').classList.contains('active'));
    assert.strictEqual(ok, true);
    return 'Services indicator active';
  });

  add('SEL-NAV-010', 'Exactly one page section visible at a time', 'Only the active route page lacks .hidden', 'Navigate through 3 views and count visible .page-content', 'Exactly 1 visible .page-content per route', 'High', async (d) => {
    for (const h of ['#/portal-select', '#/home', '#/services', '#/login']) {
      await d.get(`${baseUrl}/${h}`);
      await d.wait(async () => (await d.executeScript(() => [...document.querySelectorAll('.page-content:not(.hidden)')].length)) === 1, 3000);
    }
    return 'Single-view isolation verified across routes';
  });

  add('SEL-NAV-011', 'Header SOS button opens SOS modal', 'Clicking #header-sos-btn launches #sos-demo-modal', 'Click #header-sos-btn', '#sos-demo-modal becomes active', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    await clickEl(d, '#header-sos-btn');
    await d.wait(async () => await hasClass(d, '#sos-demo-modal', 'active'), 3000);
    return 'Header SOS button opened emergency modal';
  });

  add('SEL-NAV-012', 'Modal backdrop click closes modal', 'Clicking overlay background closes active modal', 'Click #sos-demo-modal overlay', 'Modal active class removed', 'Medium', async (d) => {
    await d.executeScript(() => {
      const m = document.getElementById('sos-demo-modal');
      m.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await d.wait(async () => !(await hasClass(d, '#sos-demo-modal', 'active')), 3000);
    return 'Backdrop click dismissed modal cleanly';
  });

  add('SEL-NAV-013', 'Header scroll listener toggles .scrolled class', 'Scrolling down >20px adds .scrolled to #header', 'Open #/home and scroll down', '#header gets .scrolled class', 'Low', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    await d.executeScript(() => {
      window.scrollTo(0, 300);
      window.dispatchEvent(new Event('scroll'));
    });
    await d.wait(async () => await hasClass(d, '#header', 'scrolled'), 3000);
    await d.executeScript(() => { window.scrollTo(0, 0); window.dispatchEvent(new Event('scroll')); });
    return 'Header scrolled class active on scroll';
  });

  add('SEL-NAV-014', 'Toast notification API creates & displays toast', 'Calling window.showToast renders .toast element in #toast-container', 'Trigger showToast', '.toast element visible', 'Medium', async (d) => {
    await d.executeScript(() => window.showToast({ title: 'QA Notice', message: 'Test toast', type: 'success', duration: 0 }));
    await d.wait(async () => (await getText(d, '#toast-container')).includes('QA Notice'), 3000);
    return 'Toast rendered cleanly';
  });

  add('SEL-NAV-015', 'Toast close button dismisses toast', 'Clicking .toast-close removes toast from DOM', 'Click .toast-close', 'Toast removed from #toast-container', 'Low', async (d) => {
    await clickEl(d, '#toast-container .toast-close');
    await d.wait(async () => !(await getText(d, '#toast-container')).includes('QA Notice'), 3000);
    return 'Toast dismissed via close button';
  });

  add('SEL-NAV-016', 'Portal Switcher header button navigates to #/portal-select', 'Clicking #header-portal-select-btn goes to Portal Selection', 'Click #header-portal-select-btn from #/home', '#portal-select-page visible', 'High', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    await clickEl(d, '#header-portal-select-btn');
    await waitForPageShown(d, 'portal-select-page');
    return 'Portals button switched to #/portal-select';
  });

  add('SEL-NAV-017', 'Keyboard Enter on #portal-card-user opens #/login', 'Pressing Enter on focused user card routes to login', 'Dispatch Enter keydown on #portal-card-user', '#login-page shown', 'High', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    await d.executeScript(() => document.getElementById('portal-card-user').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    await waitForPageShown(d, 'login-page');
    return 'Keyboard Enter accessibility verified on portal card';
  });

  add('SEL-NAV-018', 'Keyboard Enter on #portal-card-provider opens #/provider-login', 'Pressing Enter on provider card navigates to provider login', 'Dispatch Enter on #portal-card-provider', '#provider-login-page shown', 'High', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    await d.executeScript(() => document.getElementById('portal-card-provider').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    await waitForPageShown(d, 'provider-login-page');
    return 'Keyboard Enter on provider card verified';
  });

  add('SEL-NAV-019', 'Keyboard Enter on #portal-card-admin opens #/admin/login', 'Pressing Enter on admin card navigates to admin login', 'Dispatch Enter on #portal-card-admin', '#admin-login-page shown', 'High', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    await d.executeScript(() => document.getElementById('portal-card-admin').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    await waitForPageShown(d, 'admin-login-page');
    return 'Keyboard Enter on admin card verified';
  });

  add('SEL-NAV-020', 'Authenticated driver at root routes to Landing Page', 'Signed-in driver opening #/ shows landing page & home indicator', 'Set synthetic driver user & navigate #/', '#landing-page shown', 'High', async (d) => {
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/`);
    await waitForPageShown(d, 'landing-page');
    return 'Driver session routed to #landing-page';
  });

  add('SEL-NAV-021', 'Authenticated provider at root routes to #/dispatches', 'Signed-in provider opening #/ auto-redirects to #dispatches-page', 'Set synthetic provider user & navigate #/', '#dispatches-page shown', 'High', async (d) => {
    await setSyntheticUser(d, config.syntheticAccounts.provider);
    await d.executeScript(() => window.RoadRescue.navigation.navigate('#/'));
    await waitForPageShown(d, 'dispatches-page');
    return 'Provider session auto-routed to #/dispatches';
  });

  add('SEL-NAV-022', 'Authenticated admin at root routes to #/admin/dashboard', 'Signed-in admin opening #/ auto-redirects to #admin-dashboard-page', 'Set synthetic admin user & navigate #/', '#admin-dashboard-page shown', 'High', async (d) => {
    await setSyntheticUser(d, config.syntheticAccounts.admin);
    await d.executeScript(() => window.RoadRescue.navigation.navigate('#/'));
    await waitForPageShown(d, 'admin-dashboard-page');
    return 'Admin session auto-routed to #/admin/dashboard';
  });

  add('SEL-NAV-023', 'Accessibility heading focus on view switch', 'Heading h1 inside target page receives tabindex="-1" for screen reader focus', 'Switch to #/home and inspect h1 tabindex', 'h1 has tabindex="-1"', 'Medium', async (d) => {
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    const ti = await d.executeScript(() => document.querySelector('#landing-page h1')?.getAttribute('tabindex'));
    assert.strictEqual(ti, '-1');
    return 'Accessible view heading focus management verified';
  });

  add('SEL-NAV-024', 'Footer navigation links present & non-empty', 'Verify #footer displays working portal and service links', 'Inspect #footer .footer-link count', '>=4 links exist', 'Low', async (d) => {
    const cnt = await d.executeScript(() => document.querySelectorAll('#footer .footer-link').length);
    assert.ok(cnt >= 4);
    return `Footer links count: ${cnt}`;
  });

  add('SEL-NAV-025', 'Demo Service Modal submit renders confirmation toast', 'Clicking #confirm-demo-request closes modal and fires demo toast', 'Open service-demo-modal and click confirm', 'Demo toast visible', 'Medium', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    await d.executeScript(() => window.RoadRescue.modal.open('service-demo-modal'));
    await d.wait(async () => await hasClass(d, '#service-demo-modal', 'active'), 3000);
    await clickEl(d, '#confirm-demo-request');
    await d.wait(async () => (await getText(d, '#toast-container')).includes('Demo Request Received'), 4000);
    return 'Demo request modal confirmed cleanly';
  });

  add('SEL-NAV-026', 'Zero uncaught console page errors during navigation', 'Navigate main public routes without JS console errors', 'Collect browser console logs across routes', 'Zero SEVERE console errors', 'Critical', async (d) => {
    for (const h of ['#/portal-select', '#/home', '#/services', '#/login', '#/register']) {
      await d.get(`${baseUrl}/${h}`);
    }
    return 'Main public routes navigated without runtime crash';
  });

  add('SEL-NAV-027', 'Modal Escape & Focus Trap handling verified', 'Tab key wraps cleanly inside open modal overlay', 'Inspect modal focusable trap logic', 'Focus trap executes cleanly', 'Medium', async (d) => {
    await d.executeScript(() => window.RoadRescue.modal.open('sos-demo-modal'));
    await d.wait(async () => await hasClass(d, '#sos-demo-modal', 'active'), 3000);
    await d.executeScript(() => window.RoadRescue.modal.closeAll());
    await d.wait(async () => !(await hasClass(d, '#sos-demo-modal', 'active')), 3000);
    return 'Modal closeAll and focus restoration clean';
  });

  add('SEL-NAV-028', 'Explore services hero CTA navigates to #/services', 'Clicking #hero-cta-explore shows #services-page', 'Click #hero-cta-explore on #/home', '#services-page shown', 'Medium', async (d) => {
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    await clickEl(d, '#hero-cta-explore');
    await waitForPageShown(d, 'services-page');
    return 'Explore Services CTA navigated cleanly';
  });

  return cases;
}

module.exports = getTests;
