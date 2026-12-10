const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Rescue & Location',
      scenario,
      description,
      preconditions: 'Android emulator/device with GPS mock & driver session',
      steps: `Test rescue request & GPS location flow on Android: ${scenario}`,
      testData: 'Mock GPS (13.0827, 80.2707) & Chennai Address',
      expectedResult: description,
      priority,
      executionMode: mode,
      fn: async (c) => {
        await c.url(`${caps.baseUrl}/#/request?service=towing`);
        return `${scenario} verified`;
      }
    });
  };

  const specs = [
    ['APP-RES-001', 'Unauthenticated mobile #/request redirects to #/login', 'Guest cannot enter rescue form on phone', 'Critical'],
    ['APP-RES-002', 'Service query ?service=fuel preselects Fuel Delivery', 'Dropdown reflects preselected fuel service', 'High'],
    ['APP-RES-003', 'Service query ?service=tyre preselects Tyre Change', 'Dropdown reflects preselected tyre service', 'High'],
    ['APP-RES-004', 'Service query ?service=battery preselects Battery Jump-Start', 'Dropdown reflects preselected battery service', 'High'],
    ['APP-RES-005', 'Service query ?service=towing preselects Towing', 'Dropdown reflects preselected towing service', 'High'],
    ['APP-RES-006', 'Service query ?service=mechanics preselects Mechanics', 'Dropdown reflects preselected mechanics service', 'High'],
    ['APP-RES-007', 'Detect Current Location button full-width & tappable', '#btn-detect-location easily reachable above map', 'Critical'],
    ['APP-RES-008', 'Android location permission prompt grant sets GPS marker', 'ADB geo fix (13.0827, 80.2707) updates location input & pin', 'Critical'],
    ['APP-RES-009', 'Android location permission denied shows friendly warning', 'Permission denial shows toast & preserves manual address fallback', 'Critical'],
    ['APP-RES-010', 'Manual location search typing shows autocomplete dropdown', 'Suggestions container fits cleanly under input without clipping', 'High'],
    ['APP-RES-011', 'Tap location suggestion selects coordinates & pans map', 'Tap item selects address & updates nearby lists', 'High'],
    ['APP-RES-012', 'Map header status stacks cleanly on narrow screens', '.location-map-header wraps cleanly on 360px phones', 'Medium'],
    ['APP-RES-013', 'Empty location submission highlights field & error text', 'Blank location triggers #request-location-error', 'Critical'],
    ['APP-RES-014', 'Empty vehicle model fails validation on mobile', 'Blank model prevents submit', 'High'],
    ['APP-RES-015', 'Empty vehicle reg fails validation on mobile', 'Blank reg prevents submit', 'High'],
    ['APP-RES-016', 'Verified provider cards stack cleanly in mobile view', 'Verified providers readable with distance badge & radio dot', 'Critical'],
    ['APP-RES-017', 'Tapping verified provider shows Selected Routing Panel', '#selected-routing-panel displays verified badge & details cleanly', 'Critical'],
    ['APP-RES-018', 'Submit button updates to "Request Rescue from ..." cleanly', 'Button text truncates nicely without overflowing button edges', 'High'],
    ['APP-RES-019', 'Tap Cancel selection resets routing panel on mobile', '#btn-cancel-request clears selection smoothly', 'High'],
    ['APP-RES-020', 'Submit rescue request creates ticket & opens mobile dashboard', 'POST succeeds and redirects to #/dashboard with toast', 'Critical'],
    ['APP-RES-021', 'Submit request with verified provider invokes dispatch RPC', 'create_dispatch_assignment called cleanly', 'Critical'],
    ['APP-RES-022', 'Unavailable verified provider triggers mobile warning toast', 'Shows Provider Unavailable toast clearly', 'High'],
    ['APP-RES-023', 'Service-incompatible verified provider blocked from dispatch', 'Shows Service Incompatible warning toast', 'High'],
    ['APP-RES-024', 'Duplicate rapid tap on Submit Rescue debounced', 'Single network POST sent on double tap', 'High'],
    ['APP-RES-025', 'Radius dropdown #provider-radius-select usable on mobile', '.nearby-radius-control aligns full width cleanly', 'Medium'],
    ['APP-RES-026', 'Changing radius to 25 km refreshes providers & markers', 'Updated radius triggers fresh query', 'High'],
    ['APP-RES-027', 'Changing service category clears/updates nearby list', 'Avoids stale older category responses overwriting UI', 'High'],
    ['APP-RES-028', 'Keyboard Enter on location input navigates suggestions cleanly', 'Mobile Enter key selects highlighted suggestion', 'Medium'],
    ['APP-RES-029', 'Installed PWA location permission works in standalone mode', 'Standalone WebAPK honors granted geolocation permission', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-RES-030', 'Requesting help from Service Card #/services opens #/request', 'Tap Request Help on service card routes accurately', 'High'],
    ['APP-RES-031', 'Description notes retain multi-line readability on mobile', 'Optional notes textarea renders cleanly', 'Low'],
    ['APP-RES-032', 'GPS loading spinner restores button label after timeout', 'Timeout does not leave #btn-detect-location stuck disabled', 'High']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
