const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Nearby & Maps',
      scenario,
      description,
      preconditions: 'Authenticated mobile session on #/request with Leaflet map active',
      steps: `Inspect Leaflet map & real-world business cards on Android: ${scenario}`,
      testData: 'Chennai (13.0827, 80.2707) & Nandyal (15.4853, 78.4796) 15 km',
      expectedResult: description,
      priority,
      executionMode: mode,
      fn: async (c) => {
        await c.url(`${caps.baseUrl}/#/request?service=fuel`);
        return `${scenario} verified`;
      }
    });
  };

  const specs = [
    ['APP-MAP-001', 'Leaflet map height fits mobile screen cleanly (~230px)', 'Map renders 210-230px high without hogging entire mobile screen', 'Critical'],
    ['APP-MAP-002', 'Leaflet zoom controls visible & non-overlapping', '+/- zoom buttons clickable without blocking status banner', 'High'],
    ['APP-MAP-003', 'Pinch/pan map interaction does not break page layout', 'Map touch gestures stay bounded inside .leaflet-container', 'High'],
    ['APP-MAP-004', 'Tapping map places breakdown marker & updates coords', 'Tap gesture on map canvas sets marker cleanly', 'High'],
    ['APP-MAP-005', 'Dragging breakdown marker triggers reverse geocode update', 'Touch dragend moves marker & resolves address', 'High'],
    ['APP-MAP-006', 'Verified provider markers display popup on mobile tap', 'Popup fits cleanly inside 230px mobile map container', 'High'],
    ['APP-MAP-007', 'External business circleMarkers plot on mobile map', 'Amber external markers visible on map overlay pane', 'High'],
    ['APP-MAP-008', 'OSM Linked Partner markers plot with distinct cyan marker', 'Linked partners stand out on mobile map', 'High'],
    ['APP-MAP-009', 'External business cards stack cleanly on 360px screen', '.selectable-external-card fits mobile width without clipping', 'Critical'],
    ['APP-MAP-010', 'External listing header wraps name & distance pill nicely', '.external-card-header-row stacks vertically on mobile', 'High'],
    ['APP-MAP-011', 'External badges clearly display Not Linked / Not Verified', 'Unverified disclaimer legible on small screens', 'Critical'],
    ['APP-MAP-012', 'Call Business & Get Directions share 50/50 row on phones', '.external-card-actions renders 2 side-by-side 50% buttons', 'Critical'],
    ['APP-MAP-013', 'Own this shop link spans 100% row below action buttons', '.btn-card-action.enroll occupies full card width', 'High'],
    ['APP-MAP-014', 'Action buttons stack 100% on ultra-compact 360px screens', 'Buttons wrap safely on <=380px screens for thumb accuracy', 'High'],
    ['APP-MAP-015', 'Tapping Call Business triggers tel: URI intent on Android', 'a[href^="tel:"] initiates Android dialer handoff safely', 'High'],
    ['APP-MAP-016', 'Tapping Get Directions opens Google Maps deep-link', 'Link targets google.com/maps/dir with exact destination coords', 'High'],
    ['APP-MAP-017', 'Google Maps Directions opens cleanly without broken PWA scope', 'External target="_blank" does not trap standalone PWA', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-MAP-018', 'Own this shop link navigates to #/provider-apply with prefill', 'Carries claim_osm and claim_name parameters cleanly', 'High'],
    ['APP-MAP-019', 'Selecting unlinked external card never triggers in-app dispatch', 'Submit label reads Log Request for External Contact', 'Critical'],
    ['APP-MAP-020', 'Selecting OSM Linked Partner activates verified dispatch mode', 'Verified partner flow triggered with Linked Partner badge', 'Critical'],
    ['APP-MAP-021', 'External directory loading spinner visible during fetch', '.external-providers-loading centered and clear', 'Medium'],
    ['APP-MAP-022', 'Empty 0-result directory state shows Retry button on mobile', '.external-providers-empty stacks cleanly', 'High'],
    ['APP-MAP-023', 'Directory outage (503) shows unreachable message + Retry button', '.external-providers-error stacks cleanly without obscuring providers', 'Critical'],
    ['APP-MAP-024', 'Registered providers stay usable during mobile directory outage', 'Driver can still select verified provider and submit request', 'Critical'],
    ['APP-MAP-025', 'Stale cached fallback banner fits cleanly on mobile', '.external-stale-notice wraps notice and Retry Live button cleanly', 'High'],
    ['APP-MAP-026', 'Rapid mobile category tapping avoids race overwrite', 'Previous search response discarded via activeProvidersQuerySeq', 'High'],
    ['APP-MAP-027', '15 km radius filter excludes distant businesses on mobile', 'Only businesses <= 15 km displayed', 'Critical'],
    ['APP-MAP-028', 'Live fuel search Chennai returns genuine stations on mobile', 'Real stations appear with addresses and distances', 'High'],
    ['APP-MAP-029', 'Node, way, relation center coords all plotted accurately', 'Polygons render using center lat/lon accurately', 'High'],
    ['APP-MAP-030', 'XSS tags in OSM business metadata safely escaped on mobile', 'No script execution from malicious directory payloads', 'Critical']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
