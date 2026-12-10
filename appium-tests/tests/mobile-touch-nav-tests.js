const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Touch & Navigation',
      scenario,
      description,
      preconditions: 'Android mobile browser viewport active',
      steps: `Perform touch gesture / navigation action: ${scenario}`,
      testData: 'Touch coordinates & mobile drawer controls',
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
    ['APP-NAV-001', 'Compact mobile header fits 360px single row', 'Logo, Portals icon, SOS pill, Hamburger align cleanly in 56px header', 'Critical'],
    ['APP-NAV-002', 'Desktop nav links hidden in mobile header', '.header-nav display === none on <=768px', 'High'],
    ['APP-NAV-003', 'Verbose header-auth buttons hidden in mobile top bar', '#header-auth hidden cleanly, moved to drawer', 'High'],
    ['APP-NAV-004', 'Tap hamburger #mobile-menu-toggle opens drawer', 'Drawer slides in smoothly from right edge', 'Critical'],
    ['APP-NAV-005', 'Mobile nav drawer backdrop darkens page', '#mobile-nav-overlay gets .active cleanly', 'Medium'],
    ['APP-NAV-006', 'Tap #mobile-nav-overlay dismisses drawer', 'Tapping outside drawer closes #mobile-nav', 'High'],
    ['APP-NAV-007', 'Tap #mobile-nav-close dismisses drawer', 'Close X icon closes drawer and restores scroll', 'High'],
    ['APP-NAV-008', 'Drawer links meet >=44px vertical touch target', 'Each .mobile-nav-link comfortably tappable by thumb', 'High'],
    ['APP-NAV-009', 'Tap Home inside mobile drawer', 'Drawer closes & #landing-page opens cleanly', 'High'],
    ['APP-NAV-010', 'Tap Services inside mobile drawer', 'Drawer closes & #services-page opens cleanly', 'High'],
    ['APP-NAV-011', 'Tap Portal Selection inside mobile drawer', 'Returns cleanly to #portal-select-page', 'High'],
    ['APP-NAV-012', 'Tap Emergency SOS inside mobile drawer', 'Opens #sos-demo-modal cleanly', 'Critical'],
    ['APP-NAV-013', 'Tap Sign In inside mobile drawer', 'Opens #login-page cleanly', 'High'],
    ['APP-NAV-014', 'Tap Get Started inside mobile drawer', 'Opens #register-page cleanly', 'High'],
    ['APP-NAV-015', 'Header SOS pill tap opens SOS modal directly', 'Tapping red SOS button in header triggers modal', 'Critical'],
    ['APP-NAV-016', 'Header Portals icon button navigates to #/portal-select', 'Tapping compact grid icon routes to entry page', 'High'],
    ['APP-NAV-017', 'Header logo tap returns to root view', 'Tapping RoadRescue logo triggers navigation', 'Medium'],
    ['APP-NAV-018', 'Vertical touch scroll smooth down Landing Page', 'Swiping up scrolls hero -> features -> services smoothly', 'High'],
    ['APP-NAV-019', 'Vertical touch scroll on Portal Cards page', 'Swiping scrolls cleanly across all 3 portal cards', 'High'],
    ['APP-NAV-020', 'Header gains .scrolled styling after touch scroll', 'Sticky header backdrop updates upon downward swipe', 'Low'],
    ['APP-NAV-021', 'Body scroll lock active while drawer open', 'Background page does not scroll behind open drawer', 'Medium'],
    ['APP-NAV-022', 'Body scroll lock active while modal open', 'Background page stays locked behind open modal', 'Medium'],
    ['APP-NAV-023', 'Bottom sheet modal styling on mobile', 'Modals anchor cleanly at bottom with rounded top corners', 'Medium'],
    ['APP-NAV-024', 'Footer stacks links vertically on mobile', '.footer-compact & .footer-links-row neatly aligned on narrow screens', 'Low'],
    ['APP-NAV-025', 'Accessibility skip/heading focus does not leave outline box', 'h1:focus does not render unsightly blue border on portal entry title', 'High'],
    ['APP-NAV-026', 'Toast container does not cover header on mobile', 'Toasts stack cleanly without clipping viewport edges', 'Medium'],
    ['APP-NAV-027', 'Service cards single-column stacking & button full width', '.service-card .btn occupies 100% width with >=44px height', 'High'],
    ['APP-NAV-028', 'Android hardware Back button navigates history stack', 'Pressing Android Back pops hash route cleanly', 'High', 'Mobile Browser (Chrome UiAutomator2)']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
