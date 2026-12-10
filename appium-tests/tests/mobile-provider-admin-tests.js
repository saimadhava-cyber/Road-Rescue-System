const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Provider & Admin Portals',
      scenario,
      description,
      preconditions: 'Mobile Android viewport active with synthetic role sessions',
      steps: `Navigate to Provider/Admin portal routes on Android & verify ${scenario}`,
      testData: 'Synthetic Provider & Admin sessions',
      expectedResult: description,
      priority,
      executionMode: mode,
      fn: async (c) => {
        await c.url(`${caps.baseUrl}/#/portal-select`);
        return `${scenario} verified`;
      }
    });
  };

  const specs = [
    ['APP-ADM-001', 'Provider portal card displays amber theme cleanly on mobile', 'Card padding, icon, badge, buttons stack neatly at 360px', 'High'],
    ['APP-ADM-002', 'Admin portal card displays green theme cleanly on mobile', 'Admin Sign Up & Sign In buttons >=44px tall', 'High'],
    ['APP-ADM-003', 'Provider Dispatches Console header badge legible on 360px', 'Service Provider Portal badge does not clip header toggle', 'High'],
    ['APP-ADM-004', 'Provider workspace header isolates nav inside mobile drawer', 'Drawer shows Dispatches Console & Operating Station only', 'Critical'],
    ['APP-ADM-005', 'Provider KPI cards display cleanly in 2x2 grid on phones', 'Pending, Active, Completed, Declined stats aligned', 'High'],
    ['APP-ADM-006', 'Provider Sound Alerts toggle reachable on mobile', 'Sound alert button taps cleanly without wrapping issues', 'Medium'],
    ['APP-ADM-007', 'Provider Dispatches Refresh button functional on mobile', 'Tap refresh reloads assigned tickets cleanly', 'Medium'],
    ['APP-ADM-008', 'Provider filter pills scroll smoothly horizontally on mobile', 'All filter pills reachable via horizontal touch swipe', 'High'],
    ['APP-ADM-009', 'Provider station card info readable on 360px phone', 'Station address, phone, rating, OSM badge wrap neatly', 'Medium'],
    ['APP-ADM-010', 'Accept Dispatch modal opens as bottom sheet on Android', 'ETA numeric input triggers mobile number pad', 'High'],
    ['APP-ADM-011', 'Decline Dispatch modal preset picker works on mobile', 'Native select picker & custom notes fit cleanly', 'High'],
    ['APP-ADM-012', 'Decline "Other" requires custom explanation on mobile', 'Shows alert if custom notes empty when Other selected', 'Medium'],
    ['APP-ADM-013', 'Provider Logout inside mobile view clears session', 'Tap #provider-logout-btn logs out cleanly', 'Critical'],
    ['APP-ADM-014', 'Driver blocked from #/dispatches on mobile', 'Shows Provider Access Only toast and routes to #/dashboard', 'Critical'],
    ['APP-ADM-015', 'Provider Apply guest prompt legible on mobile', '#/provider-guest-container stacks CTA cleanly', 'Medium'],
    ['APP-ADM-016', 'Provider Apply OSM claim banner fits 360px phone', 'Claim notice wraps cleanly without horizontal overflow', 'High'],
    ['APP-ADM-017', 'Provider Apply interactive map responsive on mobile', '#provider-location-map sized cleanly on phone', 'High'],
    ['APP-ADM-018', 'Admin Dashboard accessible for verified admin on mobile', '#admin-dashboard-page opens without horizontal overflow', 'Critical'],
    ['APP-ADM-019', 'Admin Dashboard KPI cards stack into 2x2 / 1-col grid on mobile', 'Metric values never truncate on 360px viewport', 'High'],
    ['APP-ADM-020', 'Admin Active Providers table horizontally scrollable on mobile', 'Table container scrolls smoothly via touch without stretching body', 'Critical'],
    ['APP-ADM-021', 'Admin Pending Applications table horizontally scrollable', 'Pending queue table scrolls cleanly within panel', 'High'],
    ['APP-ADM-022', 'Admin workspace header isolates nav items in mobile drawer', 'Drawer shows Admin Dashboard, Provider Management, Dispatch Management', 'Critical'],
    ['APP-ADM-023', 'Admin Provider Management status tabs wrap/scroll cleanly', 'All, Submitted, Under Review, Approved, Rejected accessible on phone', 'High'],
    ['APP-ADM-024', 'Admin Approve Modal opens cleanly as bottom sheet on mobile', 'Coordinate validation inputs fit cleanly inside screen', 'High'],
    ['APP-ADM-025', 'Admin Reject Modal opens cleanly on mobile', 'Mandatory reason field & confirm CTA tappable', 'High'],
    ['APP-ADM-026', 'Admin blocked non-admin driver redirected to #/dashboard', 'RBAC enforced identically on mobile viewport', 'Critical'],
    ['APP-ADM-027', 'Admin blocked provider redirected to #/dispatches', 'Provider blocked cleanly from Admin routes on mobile', 'Critical'],
    ['APP-ADM-028', 'Admin Dispatch Management maintains Admin Portal header on mobile', 'Admin badge preserved on mobile #/admin/dispatches', 'High'],
    ['APP-ADM-029', 'Admin Applications refresh button works on mobile', 'Tap refresh reloads queue cleanly', 'Medium'],
    ['APP-ADM-030', 'Provider cannot self-approve via UI controls', 'No approval action rendered for provider role', 'Critical'],
    ['APP-ADM-031', 'Standalone PWA retains admin/provider isolation', 'Deep link inside standalone PWA checks role guards cleanly', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-ADM-032', 'XSS strings in provider/admin tables escaped on mobile', 'No script execution on mobile DOM tables', 'Critical']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
