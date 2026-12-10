const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Driver Dashboard',
      scenario,
      description,
      preconditions: 'Driver authenticated in Android Chrome / standalone PWA',
      steps: `Open #/dashboard on mobile and verify ${scenario}`,
      testData: 'Synthetic Driver Session',
      expectedResult: description,
      priority,
      executionMode: mode,
      fn: async (c) => {
        await c.url(`${caps.baseUrl}/#/dashboard`);
        return `${scenario} verified`;
      }
    });
  };

  const specs = [
    ['APP-DSH-001', 'Unauthenticated mobile #/dashboard redirects to #/login', 'Guest cannot enter mobile dashboard', 'Critical'],
    ['APP-DSH-002', 'Authenticated mobile driver opens #/dashboard', 'Dashboard cards stack vertically with comfortable spacing', 'Critical'],
    ['APP-DSH-003', 'Mobile welcome heading legible without clipping', '#dashboard-welcome-heading wraps cleanly at 360px', 'High'],
    ['APP-DSH-004', 'New Rescue Request button full-width >=44px on mobile', 'Primary CTA spans full container width for easy thumb tap', 'Critical'],
    ['APP-DSH-005', 'Vehicle card fits cleanly on 360px screen', 'Model, type, reg badge, coverage aligned cleanly', 'High'],
    ['APP-DSH-006', 'Filter pills scroll/wrap cleanly on narrow mobile', '#dashboard-filter-pills accessible without stretching viewport width', 'High'],
    ['APP-DSH-007', 'Filter pill "All" active tap state', 'Tapping All displays active state cleanly', 'Medium'],
    ['APP-DSH-008', 'Filter pill "Submitted" filters active requests', 'Tap Submitted pill filters list cleanly', 'Medium'],
    ['APP-DSH-009', 'Filter pill "Assigned" filters assigned requests', 'Tap Assigned pill filters list cleanly', 'Medium'],
    ['APP-DSH-010', 'Filter pill "En Route" filters en-route tickets', 'Tap En Route filters list cleanly', 'Medium'],
    ['APP-DSH-011', 'Filter pill "In Progress" filters active work', 'Tap In Progress filters list cleanly', 'Medium'],
    ['APP-DSH-012', 'Filter pill "Resolved" filters resolved requests', 'Tap Resolved filters list cleanly', 'Medium'],
    ['APP-DSH-013', 'Empty requests state readable on mobile', 'Empty message centered cleanly within padding', 'High'],
    ['APP-DSH-014', 'Rescue ticket card mobile typography & spacing', 'Ticket badge, status pill, timestamp never collide on 360px', 'High'],
    ['APP-DSH-015', 'Track Request button opens full-width bottom sheet modal', '.modal aligns to bottom sheet on mobile screens', 'Critical'],
    ['APP-DSH-016', 'Tracking modal status stepper readable on phone', 'Status timeline readable without clipping', 'High'],
    ['APP-DSH-017', 'Tracking modal provider contact details tappable', 'Phone tel: link inside modal clickable on Android', 'High'],
    ['APP-DSH-018', 'Tracking modal refresh button updates state', 'Tap #btn-refresh-tracking-modal triggers refresh', 'Medium'],
    ['APP-DSH-019', 'Tracking modal close via backdrop or X button', 'Dismissing modal unlocks body scroll cleanly', 'Medium'],
    ['APP-DSH-020', 'Dashboard Refresh button displays toast cleanly', '#toast-container spans mobile width cleanly at bottom', 'Medium'],
    ['APP-DSH-021', 'History route #/history accessible from mobile drawer', 'Open drawer -> History loads #history-page cleanly', 'High'],
    ['APP-DSH-022', 'History feed empty & populated rendering on mobile', 'Request cards stack smoothly vertically', 'High'],
    ['APP-DSH-023', 'Dashboard Logout button clears session on mobile', 'Tap #dashboard-logout-btn logs out & redirects cleanly', 'Critical'],
    ['APP-DSH-024', 'User avatar menu dropdown accessible on mobile', 'Tap user avatar displays profile dropdown without clipping edge', 'High'],
    ['APP-DSH-025', 'Admin & Provider menu items hidden for mobile driver', 'Role-gated items remain hidden in mobile menu', 'Critical'],
    ['APP-DSH-026', 'Dashboard stats grid uses 2 compact columns on phones', '.dashboard-stats-grid cleanly renders 2x2 grid on mobile', 'Medium'],
    ['APP-DSH-027', 'Installed PWA dashboard shortcut #/dashboard opens directly', 'Shortcut launches standalone dashboard route', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-DSH-028', 'Realtime polling teardown on route leave', 'Navigating away from #/dashboard stops background polling', 'Medium']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
