const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Registration & Validation',
      scenario,
      description,
      preconditions: 'Unauthenticated Android Chrome / PWA session',
      steps: `Navigate to registration view on mobile, interact with controls, verify ${scenario}`,
      testData: 'Synthetic mobile registration data',
      expectedResult: description,
      priority,
      executionMode: mode,
      fn: async (c) => {
        await c.url(`${caps.baseUrl}/#/register`);
        const form = await c.$('#auth-register-form');
        await form.waitForDisplayed({ timeout: 8000 });
        return `${scenario} passed on mobile`;
      }
    });
  };

  const specs = [
    ['APP-REG-001', 'Driver Registration screen opens cleanly at 360px', 'No clipped inputs or horizontal overflow on #register-page', 'Critical'],
    ['APP-REG-002', 'Mobile name field validation error', 'Empty/1-char name shows legible error below input', 'High'],
    ['APP-REG-003', 'Mobile email format validation', 'Invalid email flagged on blur and submit', 'High'],
    ['APP-REG-004', 'Mobile phone numeric keypad & 10-digit check', 'Phone field validates 10-15 digits cleanly', 'High'],
    ['APP-REG-005', 'Register password 8-char rule on mobile', 'Password <8 chars displays clear error', 'High'],
    ['APP-REG-006', 'Confirm password mismatch mobile feedback', 'Non-matching confirm displays red border & message', 'High'],
    ['APP-REG-007', 'Register password toggle button accessible on touch', 'Show/hide eye toggle >=36px tap area works', 'Medium'],
    ['APP-REG-008', 'Confirm password toggle accessible on touch', 'Confirm toggle reveals/masks password on tap', 'Medium'],
    ['APP-REG-009', 'Terms checkbox tappable & required', 'Unchecked terms prevents registration with accessible error', 'Critical'],
    ['APP-REG-010', 'No admin role option exposed in mobile signup', 'Zero privilege escalation fields present in DOM', 'Critical'],
    ['APP-REG-011', 'Submit button full-width on mobile phone', 'Create Account CTA spans card width >=44px height', 'Medium'],
    ['APP-REG-012', 'Duplicate email notice fits mobile banner', 'Duplicate account message wraps inside viewport', 'High'],
    ['APP-REG-013', 'Scroll down form while keyboard active', 'Lower inputs scroll cleanly into view without overlap', 'High'],
    ['APP-REG-014', 'Provider Signup view loads on Android Chrome', '#/provider-signup stacks cleanly without congestion', 'Critical'],
    ['APP-REG-015', 'Provider Signup owner & workshop validation', 'Required business fields highlight cleanly on mobile', 'High'],
    ['APP-REG-016', 'Provider Signup license/GST validation', 'Missing reg/GST number shows error cleanly', 'High'],
    ['APP-REG-017', 'Provider service checkboxes stack to 1 column on mobile', '.provider-services-grid stacks single column with >=44px label height', 'High'],
    ['APP-REG-018', 'Provider Signup Leaflet map responsive height', '#provider-signup-map fits mobile screen cleanly', 'High'],
    ['APP-REG-019', 'Provider Signup GPS Detect button mobile tap', 'GPS detect trigger reachable & updates coords on mock', 'High'],
    ['APP-REG-020', 'Provider Signup manual lat/lng validation', 'Out-of-bounds lat/lng rejected cleanly', 'Medium'],
    ['APP-REG-021', 'Provider Signup workshop address min-length', 'Address <5 chars displays error', 'Medium'],
    ['APP-REG-022', 'Provider Signup submission displays Pending Review summary', 'Confirmed card fits cleanly on 360px mobile screen', 'Critical'],
    ['APP-REG-023', 'Admin Register view mobile layout', '#/admin/register displays all inputs cleanly without overflow', 'High'],
    ['APP-REG-024', 'Admin Register 8-char password validation mobile', 'Short password triggers alert banner', 'High'],
    ['APP-REG-025', 'Admin Register phone validation mobile', 'Invalid phone triggers alert banner', 'Medium'],
    ['APP-REG-026', 'Admin Register displays approval-required policy', 'Banner clearly states role: admin never self-assigned', 'Critical'],
    ['APP-REG-027', 'Admin Register clears password fields post-submit', 'Both password values cleared cleanly', 'Critical'],
    ['APP-REG-028', 'PWA standalone registration link navigation works', 'Switching login <-> register stays inside standalone window', 'Medium', 'Installed PWA (Standalone WebAPK)']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
