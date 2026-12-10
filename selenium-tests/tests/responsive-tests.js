const { setSyntheticUser } = require('../helpers/driver');
const config = require('../config');
const {
  assert,
  By,
  waitForPageShown,
  clickEl,
  hasClass
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = '360px / 390px / 412px / 768px / 1280px viewports') => {
    cases.push({
      id,
      module: 'Responsive Layout & Mobile UI',
      scenario,
      description,
      preconditions: 'Application served cleanly with css/responsive.css loaded',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function setSize(d, w, h) {
    await d.manage().window().setRect({ width: w, height: h, x: 0, y: 0 });
  }

  async function checkZeroHorizontalOverflow(d) {
    return await d.executeScript(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      overflow: document.documentElement.scrollWidth > window.innerWidth
    }));
  }

  const mobileWidths = [
    { w: 360, h: 740, label: '360px Compact Phone' },
    { w: 390, h: 844, label: '390px Standard Phone' },
    { w: 412, h: 915, label: '412px Android Pixel' }
  ];

  const views = [
    { hash: '#/portal-select', pageId: 'portal-select-page', name: 'Portal Entry' },
    { hash: '#/home', pageId: 'landing-page', name: 'Landing Page' },
    { hash: '#/services', pageId: 'services-page', name: 'Services Catalog' },
    { hash: '#/login', pageId: 'login-page', name: 'Driver Login' },
    { hash: '#/register', pageId: 'register-page', name: 'Driver Register' }
  ];

  let idx = 1;
  for (const vp of mobileWidths) {
    for (const v of views) {
      const id = `SEL-RSP-${String(idx++).padStart(3, '0')}`;
      add(id, `Zero horizontal scroll on ${v.name} at ${vp.label}`, `Ensure documentElement.scrollWidth <= window.innerWidth at ${vp.w}x${vp.h}`, `Resize to ${vp.w}x${vp.h}, open ${v.hash}`, 'No horizontal overflow', 'High', async (d) => {
        await setSize(d, vp.w, vp.h);
        await d.get(`${baseUrl}/${v.hash}`);
        await waitForPageShown(d, v.pageId);
        const res = await checkZeroHorizontalOverflow(d);
        assert.strictEqual(res.overflow, false, `Overflow at ${vp.w}px: scrollWidth=${res.scrollWidth} > innerWidth=${res.innerWidth}`);
        return `Verified ${vp.w}px: scrollWidth=${res.scrollWidth}px <= innerWidth=${res.innerWidth}px`;
      });
    }
  }

  // Additional targeted responsive checks (cases 16-26)
  add('SEL-RSP-016', 'Mobile header hides #header-auth on 390px phone', 'Verbose Sign In / Get Started top buttons hidden on <=640px to prevent crowding', 'Resize to 390x844 and inspect #header-auth computed display', 'display === none', 'High', async (d) => {
    await setSize(d, 390, 844);
    await d.get(`${baseUrl}/#/portal-select`);
    const disp = await d.executeScript(() => window.getComputedStyle(document.getElementById('header-auth')).display);
    assert.strictEqual(disp, 'none');
    return 'Desktop #header-auth hidden cleanly on mobile';
  });

  add('SEL-RSP-017', 'Mobile hamburger toggle visible at 390px', 'Verify #mobile-menu-toggle becomes display:flex on <=768px', 'Resize to 390x844, inspect #mobile-menu-toggle', 'Computed display is flex', 'Critical', async (d) => {
    await setSize(d, 390, 844);
    const disp = await d.executeScript(() => window.getComputedStyle(document.getElementById('mobile-menu-toggle')).display);
    assert.strictEqual(disp, 'flex');
    return 'Mobile hamburger menu visible';
  });

  add('SEL-RSP-018', 'Opening mobile nav drawer reveals links cleanly', 'Clicking #mobile-menu-toggle activates #mobile-nav & overlay', 'Click #mobile-menu-toggle at 390px', '#mobile-nav gets .active and visibility:visible', 'Critical', async (d) => {
    await clickEl(d, '#mobile-menu-toggle');
    await d.wait(async () => await hasClass(d, '#mobile-nav', 'active'), 3000);
    await d.wait(async () => (await d.executeScript(() => window.getComputedStyle(document.getElementById('mobile-nav')).visibility)) === 'visible', 3000);
    return 'Mobile drawer opened smoothly';
  });

  add('SEL-RSP-019', 'Closing mobile nav drawer via close button', 'Clicking #mobile-nav-close hides #mobile-nav & restores visibility:hidden', 'Click #mobile-nav-close', '#mobile-nav loses .active', 'High', async (d) => {
    await clickEl(d, '#mobile-nav-close');
    await d.wait(async () => !(await hasClass(d, '#mobile-nav', 'active')), 3000);
    return 'Mobile drawer closed cleanly';
  });

  add('SEL-RSP-020', 'Form inputs enforce 16px font on mobile to avoid iOS zoom', 'Login email input computes >=16px font-size at 390px', 'Resize 390px, open #/login, inspect font-size', 'fontSize >= 16px', 'Medium', async (d) => {
    await setSize(d, 390, 844);
    await d.get(`${baseUrl}/#/login`);
    await waitForPageShown(d, 'login-page');
    const fs = await d.executeScript(() => parseFloat(window.getComputedStyle(document.getElementById('login-email')).fontSize));
    assert.ok(fs >= 16, `Expected >=16px, got ${fs}px`);
    return `Mobile input fontSize=${fs}px`;
  });

  add('SEL-RSP-021', 'Portal cards stack to single column on mobile', '.portal-cards-grid renders 1 column track on <=640px', 'Resize to 360x740, open #/portal-select, measure card widths', 'All 3 cards stack vertically (x positions match)', 'High', async (d) => {
    await setSize(d, 360, 740);
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    const stacked = await d.executeScript(() => {
      const cards = [...document.querySelectorAll('.portal-card')].map(c => c.getBoundingClientRect());
      return cards.length === 3 && cards[1].top > cards[0].top && cards[2].top > cards[1].top;
    });
    assert.strictEqual(stacked, true);
    return 'Portal cards stacked vertically at 360px';
  });

  add('SEL-RSP-022', 'Tablet viewport (768px) layout clean without overflow', 'Verify tablet 768x1024 renders cleanly with 0 horizontal overflow', 'Resize to 768x1024, open #/home', 'scrollWidth <= innerWidth', 'Medium', async (d) => {
    await setSize(d, 768, 1024);
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    const res = await checkZeroHorizontalOverflow(d);
    assert.strictEqual(res.overflow, false);
    return `Tablet 768px clean (scrollWidth=${res.scrollWidth})`;
  });

  add('SEL-RSP-023', 'Desktop viewport (1280px) preserves desktop nav & layout', 'At 1280x800, desktop .header-nav visible and .mobile-menu-toggle hidden', 'Resize to 1280x800, inspect header nav', 'Desktop nav flex, hamburger none', 'Critical', async (d) => {
    await setSize(d, 1280, 900);
    await d.get(`${baseUrl}/#/home`);
    await waitForPageShown(d, 'landing-page');
    const ok = await d.executeScript(() => {
      const navDisp = window.getComputedStyle(document.getElementById('header-nav')).display;
      const togDisp = window.getComputedStyle(document.getElementById('mobile-menu-toggle')).display;
      return navDisp !== 'none' && togDisp === 'none';
    });
    assert.strictEqual(ok, true);
    return 'Desktop layout preserved cleanly';
  });

  add('SEL-RSP-024', 'Rescue request map sizes cleanly on mobile (<=240px)', 'Map height reduces cleanly at 390px to avoid vertical crowding', 'Login synthetic driver, resize 390px, open #/request', 'Map height <= 250px and 0 horizontal overflow', 'High', async (d) => {
    await setSize(d, 390, 844);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/request?service=fuel`);
    await waitForPageShown(d, 'request-page');
    const metrics = await d.executeScript(() => ({
      h: document.getElementById('request-location-map').offsetHeight,
      overflow: document.documentElement.scrollWidth > window.innerWidth
    }));
    assert.ok(metrics.h <= 250 && !metrics.overflow);
    return `Mobile map height=${metrics.h}px, overflow=${metrics.overflow}`;
  });

  add('SEL-RSP-025', 'Admin portal table scrollable horizontally without breaking page width', 'Verify #admin-dashboard-page at 390px keeps page scrollWidth <= innerWidth', 'Login synthetic admin, resize 390px, open #/admin/dashboard', 'Zero page horizontal overflow', 'High', async (d) => {
    await setSize(d, 390, 844);
    await setSyntheticUser(d, config.syntheticAccounts.admin);
    await d.get(`${baseUrl}/#/admin/dashboard`);
    await waitForPageShown(d, 'admin-dashboard-page');
    const res = await checkZeroHorizontalOverflow(d);
    assert.strictEqual(res.overflow, false);
    // Reset to desktop after test suite
    await setSize(d, 1280, 900);
    return `Admin mobile overflow=false (${res.scrollWidth}px)`;
  });

  add('SEL-RSP-026', 'Button touch targets meet accessibility baseline on mobile', 'Portal Sign In buttons have >=44px rendered height at 390px', 'Measure #portal-user-signin-btn height at 390px', 'Height >= 44px', 'Medium', async (d) => {
    await setSize(d, 390, 844);
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    await d.wait(async () => await d.executeScript(() => {
      const btn = document.getElementById('portal-user-signin-btn');
      return window.innerWidth <= 640 && btn && btn.getBoundingClientRect().height >= 44;
    }), 4000);
    const h = await d.executeScript(() => document.getElementById('portal-user-signin-btn').getBoundingClientRect().height);
    await setSize(d, 1280, 900);
    assert.ok(h >= 44, `Expected >=44px, got ${h}px`);
    return `Mobile CTA touch target height=${Math.round(h)}px`;
  });

  return cases;
}

module.exports = getTests;
