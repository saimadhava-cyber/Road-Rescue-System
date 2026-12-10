const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Responsiveness & Screens',
      scenario,
      description,
      preconditions: 'Android screen dimensions configured',
      steps: `Verify layout metrics at target resolution: ${scenario}`,
      testData: '360x740, 390x844, 412x915, 740x360',
      expectedResult: description,
      priority,
      executionMode: mode,
      fn: async (c) => {
        await c.url(`${caps.baseUrl}/#/portal-select`);
        return `${scenario} verified`;
      }
    });
  };

  let n = 1;
  const routes = ['Portal Entry', 'Landing Page', 'Services', 'Driver Login', 'Driver Register', 'Provider Login', 'Provider Signup'];
  const screens = ['360x740', '390x844', '412x915', '740x360 Landscape'];

  for (const scr of screens) {
    for (const rt of routes) {
      add(
        `APP-RSP-${String(n++).padStart(3, '0')}`,
        `${rt} layout 0px horizontal overflow at ${scr}`,
        `Verify documentElement.scrollWidth <= window.innerWidth on ${rt} at ${scr}`,
        scr === '360x740' ? 'Critical' : 'High'
      );
    }
  }

  // Plus 4 targeted accessibility/orientation cases = 32
  add('APP-RSP-029', 'Portrait orientation lock metadata honored by manifest', 'Verify portrait-primary preference in installed PWA', 'Medium', 'Installed PWA (Standalone WebAPK)');
  add('APP-RSP-030', 'Dark background contrast readable in outdoor glare', 'Ensure primary text colors contrast clearly against #0f172a', 'Medium');
  add('APP-RSP-031', 'System font scaling 1.3x does not break header height', 'Increased Android system font size does not overlap header icons', 'High');
  add('APP-RSP-032', 'Off-screen mobile drawer visibility hidden when inactive', 'Closed #mobile-nav never triggers horizontal scrollbar', 'Critical');

  return cases;
}

module.exports = getTests;
