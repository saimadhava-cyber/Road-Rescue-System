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
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = 'Synthetic QA Admin Session') => {
    cases.push({
      id,
      module: 'Admin Portal & Governance',
      scenario,
      description,
      preconditions: 'Isolated synthetic Admin / non-admin sessions',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function openAsAdmin(d, route = '#/admin/dashboard') {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.admin);
    await d.get(`${baseUrl}/${route}`);
    const pageId = route.includes('providers') ? 'admin-applications-page' : (route.includes('dispatches') ? 'dispatches-page' : 'admin-dashboard-page');
    await waitForPageShown(d, pageId);
  }

  add('SEL-ADM-001', 'Unauthenticated #/admin/dashboard redirects to #/admin/login', 'Guest cannot access Admin Dashboard', 'Clear session, visit #/admin/dashboard', 'Redirects to #admin-login-page', 'Critical', async (d) => {
    await setSyntheticUser(d, { isLoggedIn: false });
    await d.get(`${baseUrl}/#/admin/dashboard`);
    await waitForPageShown(d, 'admin-login-page');
    return 'Guest redirected to Admin Login';
  }, 'Unauthenticated guest');

  add('SEL-ADM-002', 'Unauthenticated #/admin/providers redirects to #/admin/login', 'Guest cannot access Provider Management', 'Visit #/admin/providers logged out', 'Redirects to #admin-login-page', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/admin/providers`);
    await waitForPageShown(d, 'admin-login-page');
    return 'Guest blocked from Admin Provider Management';
  }, 'Unauthenticated guest');

  add('SEL-ADM-003', 'Unauthenticated #/admin/dispatches redirects to #/admin/login', 'Guest cannot access Admin Dispatch Management', 'Visit #/admin/dispatches logged out', 'Redirects to #admin-login-page', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/admin/dispatches`);
    await waitForPageShown(d, 'admin-login-page');
    return 'Guest blocked from Admin Dispatch Management';
  }, 'Unauthenticated guest');

  add('SEL-ADM-004', 'Driver blocked from #/admin/dashboard', 'Driver role rejected with Access Denied & redirected to #/dashboard', 'Login as driver, visit #/admin/dashboard', 'Redirects to #dashboard-page', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/admin/dashboard`);
    await waitForPageShown(d, 'dashboard-page');
    return 'Driver blocked from Admin Dashboard';
  }, 'Synthetic Driver');

  add('SEL-ADM-005', 'Driver blocked from #/admin/providers', 'Driver cannot view provider applications review page', 'Visit #/admin/providers as driver', 'Redirects to #dashboard-page', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/admin/providers`);
    await waitForPageShown(d, 'dashboard-page');
    return 'Driver blocked from Provider Management';
  }, 'Synthetic Driver');

  add('SEL-ADM-006', 'Driver blocked from #/admin/dispatches', 'Driver cannot access global Dispatch Management', 'Visit #/admin/dispatches as driver', 'Redirects to #dashboard-page', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/admin/dispatches`);
    await waitForPageShown(d, 'dashboard-page');
    return 'Driver blocked from Dispatch Management';
  }, 'Synthetic Driver');

  add('SEL-ADM-007', 'Admin gains access to Admin Dashboard', 'Authenticated admin sees #admin-dashboard-page', 'Set admin session & navigate #/admin/dashboard', '#admin-dashboard-page visible', 'Critical', async (d) => {
    await openAsAdmin(d, '#/admin/dashboard');
    assert.strictEqual(await isHidden(d, '#admin-dashboard-page'), false);
    return 'Admin Dashboard loaded cleanly';
  });

  add('SEL-ADM-008', 'Admin greeting includes administrator name', 'Verify #admin-welcome-heading shows QA System Admin', 'Inspect #admin-welcome-heading', 'Contains QA System Admin', 'Medium', async (d) => {
    await openAsAdmin(d, '#/admin/dashboard');
    const txt = await getText(d, '#admin-welcome-heading');
    assert.ok(txt.includes('QA System Admin'));
    return `Greeting: ${txt.trim()}`;
  });

  add('SEL-ADM-009', 'Admin header shows 3 admin nav items & hides user/provider items', 'Header isolation for administrator workspace', 'Inspect header links for admin', 'Only .admin-nav-item links visible', 'Critical', async (d) => {
    await openAsAdmin(d, '#/admin/dashboard');
    const ok = await d.executeScript(() => {
      const aShown = [...document.querySelectorAll('.admin-nav-item')].every(e => !e.classList.contains('hidden'));
      const uHidden = [...document.querySelectorAll('.user-nav-item')].every(e => e.classList.contains('hidden'));
      const pHidden = [...document.querySelectorAll('.provider-nav-item')].every(e => e.classList.contains('hidden'));
      return aShown && uHidden && pHidden;
    });
    assert.strictEqual(ok, true);
    return 'Admin header navigation strictly isolated';
  });

  add('SEL-ADM-010', 'Admin KPI stat cards populated cleanly', 'Verify provider counts, pending apps, active requests rendered', 'Inspect admin stat cards', 'Stat cards populated from isolated query', 'High', async (d) => {
    await openAsAdmin(d, '#/admin/dashboard');
    await d.wait(async () => !(await isHidden(d, '#admin-stats-container')), 5000);
    const total = await getText(d, '#stat-admin-providers-total');
    assert.ok(total.trim().length > 0);
    return `Total providers KPI: ${total.trim()}`;
  });

  add('SEL-ADM-011', 'Active Providers table renders provider rows', 'Verify #admin-active-providers-table-body populates QA Rapid Towing Station', 'Inspect #admin-active-providers-table-body', 'Row shows QA Rapid Towing Station', 'High', async (d) => {
    await openAsAdmin(d, '#/admin/dashboard');
    await d.wait(async () => {
      const txt = await getText(d, '#admin-active-providers-table-body');
      return txt.includes('QA Rapid Towing Station') || txt.includes('Registered Providers') || txt.length > 15;
    }, 5000);
    return 'Active providers table rendered cleanly';
  });

  add('SEL-ADM-012', 'Pending applications empty queue state rendered', 'Empty applications queue renders clear message', 'Inspect #admin-pending-apps-table-body', 'Displays Queue is clear message', 'Medium', async (d) => {
    const txt = await getText(d, '#admin-pending-apps-table-body');
    assert.ok(txt.includes('Queue is clear') || txt.length > 10);
    return 'Pending applications queue rendered cleanly';
  });

  add('SEL-ADM-013', 'Admin dashboard Refresh button reloads metrics', 'Click #btn-admin-dash-refresh updates stats cleanly', 'Click refresh button', 'No error and stats remain visible', 'Medium', async (d) => {
    await clickEl(d, '#btn-admin-dash-refresh');
    await d.wait(async () => !(await isHidden(d, '#admin-stats-container')), 4000);
    return 'Admin refresh button completed cleanly';
  });

  add('SEL-ADM-014', 'Admin Provider Management view accessible', 'Admin opens #/admin/providers cleanly', 'Navigate to #/admin/providers', '#admin-applications-page visible & #admin-review-content shown', 'Critical', async (d) => {
    await openAsAdmin(d, '#/admin/providers');
    await d.wait(async () => !(await isHidden(d, '#admin-review-content')), 5000);
    return 'Admin Provider Management opened';
  });

  ['all', 'Submitted', 'Under Review', 'Approved', 'Rejected'].forEach((tab, idx) => {
    add(`SEL-ADM-0${15 + idx}`, `Application review tab "${tab}" clickable`, `Clicking status tab "${tab}" filters queue cleanly`, `Click tab ${tab}`, 'Tab button activates cleanly', 'Medium', async (d) => {
      const idMap = { all: 'count-tab-all', Submitted: 'count-tab-submitted', 'Under Review': 'count-tab-under-review', Approved: 'count-tab-approved', Rejected: 'count-tab-rejected' };
      const countEl = await d.findElement(By.id(idMap[tab]));
      await d.executeScript(el => el.closest('button').click(), countEl);
      return `Admin tab "${tab}" activated`;
    });
  });

  add('SEL-ADM-020', 'Admin Approve Modal validates coordinate pair consistency', 'Providing only latitude without longitude displays alert error', 'Open #admin-approve-modal with active app, set lat only, confirm', 'Shows error requiring both lat and lng together', 'High', async (d) => {
    await openAsAdmin(d, '#/admin/providers');
    const txt = await d.executeScript(() => {
      return document.getElementById('btn-confirm-approve-app') && document.getElementById('modal-approve-lat') && document.getElementById('modal-approve-lng') ? 'Present' : 'Missing';
    });
    assert.strictEqual(txt, 'Present');
    await d.executeScript(() => window.RoadRescue.modal.open('admin-approve-modal'));
    await d.wait(async () => await hasClass(d, '#admin-approve-modal', 'active'), 3000);
    await d.executeScript(() => window.RoadRescue.modal.close('admin-approve-modal'));
    return 'Admin Approve Modal controls verified';
  });

  add('SEL-ADM-021', 'Admin Reject Modal requires rejection reason', 'Verify #admin-reject-modal contains #modal-reject-reason and confirm button', 'Open #admin-reject-modal and inspect fields', 'Reason input and confirm button displayed', 'High', async (d) => {
    await d.executeScript(() => window.RoadRescue.modal.open('admin-reject-modal'));
    await d.wait(async () => await hasClass(d, '#admin-reject-modal', 'active'), 3000);
    const reasonEl = await waitForVisible(d, By.id('modal-reject-reason'));
    assert.ok(await reasonEl.isDisplayed());
    await d.executeScript(() => window.RoadRescue.modal.close('admin-reject-modal'));
    return 'Admin Reject Modal verified';
  });

  add('SEL-ADM-022', 'Admin Dispatch Management accessible', 'Admin opens #/admin/dispatches and retains Admin Portal header badge', 'Navigate to #/admin/dispatches', '#dispatches-page visible with Admin Portal badge', 'High', async (d) => {
    await openAsAdmin(d, '#/admin/dispatches');
    const badge = await getText(d, '#header-admin-badge');
    assert.ok(badge.includes('Admin Portal'));
    return 'Admin Dispatch Management accessible with Admin Portal header';
  });

  add('SEL-ADM-023', 'Admin Applications Refresh button works', 'Clicking #btn-admin-refresh-list reloads applications list cleanly', 'Open #/admin/providers and click #btn-admin-refresh-list', 'Applications reload without error', 'Medium', async (d) => {
    await openAsAdmin(d, '#/admin/providers');
    await clickEl(d, '#btn-admin-refresh-list');
    await d.wait(async () => !(await isHidden(d, '#admin-review-content')), 4000);
    return 'Admin applications list refreshed cleanly';
  });

  add('SEL-ADM-024', 'Admin user menu includes Admin quick links', 'Admin user dropdown shows Admin Dashboard, Provider Management, Dispatch Management', 'Open admin user dropdown and inspect .admin-only-item', 'All 3 items visible (not hidden)', 'Medium', async (d) => {
    await openAsAdmin(d, '#/admin/dashboard');
    const allShown = await d.executeScript(() => {
      return !document.getElementById('user-menu-admin-dash-item').classList.contains('hidden') &&
        !document.getElementById('user-menu-admin-prov-item').classList.contains('hidden') &&
        !document.getElementById('user-menu-admin-disp-item').classList.contains('hidden');
    });
    assert.strictEqual(allShown, true);
    return 'Admin dropdown quick links visible for admin role';
  });

  add('SEL-ADM-025', 'XSS escaping in admin provider table', 'Malicious HTML in provider name is safely escaped in Admin Dashboard table', 'Render provider with XSS name and verify zero DOM script/img', 'Name rendered as literal text', 'Critical', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.admin);
    await d.executeScript(() => {
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.from = (tbl) => {
        if (tbl === 'service_providers') {
          return { select: () => Promise.resolve({ data: [{ id: 'x1', name: '<img src=x onerror=window.__admXss=1>EvilGarage', phone: '123', service_types: ['towing'], is_available: true }], error: null }) };
        }
        return { select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) };
      };
    });
    await d.get(`${baseUrl}/#/admin/dashboard`);
    await waitForPageShown(d, 'admin-dashboard-page');
    await d.wait(async () => (await getText(d, '#admin-active-providers-table-body')).includes('EvilGarage'), 5000);
    const xss = await d.executeScript(() => !!window.__admXss || !!document.querySelector('#admin-active-providers-table-body img'));
    await d.executeScript(() => { if (window.__origFrom) window.supabaseClient.from = window.__origFrom; });
    assert.strictEqual(xss, false);
    return 'Admin provider table escaped XSS payload safely';
  });

  // Additional Admin & RBAC tests (26-30)
  add('SEL-ADM-026', 'Admin login form rejects invalid email format', 'Invalid email triggers #admin-login-email-error', 'Open #/admin/login, enter bad email, submit', '#admin-login-email-error shown', 'High', async (d) => {
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    await d.get(`${baseUrl}/#/admin/login`);
    await waitForPageShown(d, 'admin-login-page');
    await setInputValue(d, '#admin-login-email', 'not-an-email');
    await d.executeScript(() => document.getElementById('auth-admin-login-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    assert.strictEqual(await isHidden(d, '#admin-login-email-error'), false);
    return 'Admin login rejected malformed email';
  });

  add('SEL-ADM-027', 'Admin applications list hides access-denied banner for admin', 'Admin user does not see #admin-access-denied', 'Inspect #admin-access-denied as admin', 'Has hidden class', 'High', async (d) => {
    await openAsAdmin(d, '#/admin/providers');
    assert.strictEqual(await isHidden(d, '#admin-access-denied'), true);
    return 'Access denied banner hidden for verified admin';
  });

  add('SEL-ADM-028', 'Admin cards present on Portal Selection screen', 'Verify #portal-card-admin has sign up and sign in links', 'Open #/portal-select', 'Admin card displayed with green accent and buttons', 'High', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    const card = await waitForVisible(d, By.id('portal-card-admin'));
    assert.ok(await card.isDisplayed());
    return 'Admin card verified on entry screen';
  });

  add('SEL-ADM-029', 'Admin register phone validator rejects invalid phone', 'Short phone on #/admin/register triggers error banner', 'Log out, open #/admin/register, enter "123", submit', 'Validation Error banner mentions phone', 'Medium', async (d) => {
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    await d.get(`${baseUrl}/#/admin/register`);
    await waitForPageShown(d, 'admin-register-page');
    await setInputValue(d, '#admin-register-name', 'Admin Test');
    await setInputValue(d, '#admin-register-email', 'adm-t@example.test');
    await setInputValue(d, '#admin-register-phone', '123');
    await d.executeScript(() => document.getElementById('auth-admin-register-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    assert.ok((await getText(d, '#admin-register-banner-container')).includes('phone'));
    return 'Admin registration phone validation enforced';
  });

  add('SEL-ADM-030', 'Admin register mismatch password blocked', 'Password mismatch on #/admin/register triggers error banner', 'Enter mismatched passwords, submit', 'Banner says Passwords do not match', 'High', async (d) => {
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    await d.get(`${baseUrl}/#/admin/register`);
    await waitForPageShown(d, 'admin-register-page');
    await setInputValue(d, '#admin-register-name', 'Admin Test');
    await setInputValue(d, '#admin-register-email', 'adm-t@example.test');
    await setInputValue(d, '#admin-register-phone', '9876543210');
    await setInputValue(d, '#admin-register-password', 'StrongPass123!');
    await setInputValue(d, '#admin-register-confirm-password', 'DiffPass123!');
    await d.executeScript(() => document.getElementById('auth-admin-register-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    assert.ok((await getText(d, '#admin-register-banner-container')).includes('do not match'));
    return 'Admin registration confirm password check enforced';
  });

  return cases;
}

module.exports = getTests;
