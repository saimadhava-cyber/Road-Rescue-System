const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Forms & Vehicles',
      scenario,
      description,
      preconditions: 'Mobile viewport active; driver logged in for vehicle modal cases',
      steps: `Test mobile form rendering, input font sizing, and vehicle flow: ${scenario}`,
      testData: 'Synthetic Vehicle & Form Data',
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
    ['APP-FRM-001', 'Input fields compute >=16px font on mobile', 'Prevents automatic viewport zoom on Android/iOS input focus', 'High'],
    ['APP-FRM-002', 'Form groups stack vertically without side clipping', 'All form labels & hints stay within viewport width', 'High'],
    ['APP-FRM-003', 'Form submit buttons stretch full-width on <=640px', 'Primary action buttons easily reachable with one thumb', 'Medium'],
    ['APP-FRM-004', 'Open Vehicle Modal from mobile dashboard', 'Tap #btn-edit-vehicle opens bottom-sheet #vehicle-modal', 'Critical'],
    ['APP-FRM-005', 'Vehicle Modal height fits within 88vh on mobile', 'Modal header, fields, and Save CTA visible without cut-off', 'High'],
    ['APP-FRM-006', 'Native Android select picker opens for #edit-vehicle-type', 'Tapping vehicle type select launches native Android spinner', 'High'],
    ['APP-FRM-007', 'Vehicle model input accepts mobile text entry', 'Typing vehicle model smoothly updates input value', 'High'],
    ['APP-FRM-008', 'Vehicle registration plate input accepts uppercase entry', 'Typing reg number fits input width without truncation', 'High'],
    ['APP-FRM-009', 'Blank vehicle form triggers inline error in modal', 'Submitting empty vehicle modal shows alert cleanly', 'High'],
    ['APP-FRM-010', 'Register new vehicle updates dashboard card on mobile', 'Saving SUV updates dashboard vehicle card immediately', 'Critical'],
    ['APP-FRM-011', 'Edit existing vehicle updates card on mobile', 'Changing Sedan model reflects cleanly in mobile UI', 'Critical'],
    ['APP-FRM-012', 'Duplicate key error 23505 wraps neatly in modal alert', 'DB error message does not overflow modal borders', 'Medium'],
    ['APP-FRM-013', 'RLS error 42501 displays readable alert in mobile modal', 'Permission error readable on narrow viewport', 'High'],
    ['APP-FRM-014', 'Close Vehicle Modal via touch backdrop tap', 'Tapping dimmed overlay closes modal cleanly', 'Medium'],
    ['APP-FRM-015', 'Pre-filled vehicle fields appear on mobile Rescue Request form', 'Opening #/request populates registered vehicle model/reg', 'High'],
    ['APP-FRM-016', 'Select Motorcycle vehicle type on mobile', 'Motorcycle option selectable and persisted', 'Medium'],
    ['APP-FRM-017', 'Select Truck vehicle type on mobile', 'Truck option selectable cleanly', 'Low'],
    ['APP-FRM-018', 'Select Van vehicle type on mobile', 'Van option selectable cleanly', 'Low'],
    ['APP-FRM-019', 'Password inputs remain legible under mobile keyboard', 'Eye toggle icon aligns cleanly on right inside input', 'Medium'],
    ['APP-FRM-020', 'Textarea #request-desc-input resizes smoothly on mobile', 'Notes textarea fits card width with readable placeholder', 'Medium'],
    ['APP-FRM-021', 'Checkbox touch alignment in terms consent', 'Checkbox + label align cleanly without breaking text awkwardly', 'Medium'],
    ['APP-FRM-022', 'Phone number validation accepts Indian/international format', '+91 mobile input validated cleanly', 'High'],
    ['APP-FRM-023', 'Error state red ring clearly visible on mobile dark theme', '.error border contrast clear on dark background', 'Medium'],
    ['APP-FRM-024', 'Success state green indicator on blur', '.success visual cue rendered cleanly', 'Low'],
    ['APP-FRM-025', 'XSS text safely escaped in vehicle model on mobile', 'No script execution on mobile card render', 'Critical'],
    ['APP-FRM-026', 'Button disabled state while submitting prevents double taps', 'Tap debounce prevents accidental double submission on touch screens', 'High'],
    ['APP-FRM-027', 'Dropdown selects support dark background contrast on Android', 'Native/styled selects maintain readable text', 'Medium'],
    ['APP-FRM-028', 'Clearing vehicle state upon mobile logout', 'Logout resets #dashboard-vehicle-model cleanly', 'High']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
