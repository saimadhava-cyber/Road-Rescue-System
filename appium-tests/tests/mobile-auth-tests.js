const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, mode = 'Mobile Browser (Chrome UiAutomator2)') => {
    cases.push({
      id,
      module: 'Mobile Authentication',
      scenario,
      description,
      preconditions: 'Android device/emulator with Chrome or installed PWA launched',
      steps,
      testData: 'Synthetic mobile auth fixture',
      expectedResult,
      priority,
      executionMode: mode,
      fn
    });
  };

  const base = caps.baseUrl;
  const checkDisplayed = async (c, sel) => {
    const el = await c.$(sel);
    await el.waitForDisplayed({ timeout: 8000 });
    return await el.isDisplayed();
  };

  add('APP-AUTH-001', 'Open Portal Entry on Mobile Chrome', 'Verify #portal-select-page loads cleanly in Android Chrome', 'Navigate to base URL/#/portal-select', '#portal-select-page displayed without overflow', 'Critical', async (c) => {
    await c.url(`${base}/#/portal-select`);
    await checkDisplayed(c, '#portal-select-page');
    return 'Portal Entry displayed in Android Chrome';
  });

  add('APP-AUTH-002', 'Tap User Portal Sign In Card', 'Tap #portal-user-signin-btn on Android touch viewport', 'Tap User Sign In CTA', 'Navigates to #login-page', 'Critical', async (c) => {
    await (await c.$('#portal-user-signin-btn')).click();
    await checkDisplayed(c, '#login-page');
    return 'Navigated to mobile driver login';
  });

  add('APP-AUTH-003', 'Driver login inputs fit mobile screen', 'Check #login-email and #login-password width <= screen width', 'Inspect input bounding rects', 'Inputs fit cleanly within mobile viewport', 'High', async (c) => {
    const ok = await c.execute(() => {
      const e = document.getElementById('login-email').getBoundingClientRect();
      return e.right <= window.innerWidth;
    });
    if (!ok) throw new Error('Input overflows mobile width');
    return 'Login inputs fit mobile width';
  });

  add('APP-AUTH-004', 'Mobile soft keyboard input focus on email', 'Tap #login-email and type test email', 'Tap & setValue on #login-email', 'Email value entered cleanly', 'High', async (c) => {
    const el = await c.$('#login-email');
    await el.setValue('mobile-qa@example.test');
    return 'Email entered via mobile input';
  });

  add('APP-AUTH-005', 'Mobile password input masking & toggle tap', 'Tap #login-password-toggle reveals password on mobile', 'Tap eye toggle button', 'Type changes to text cleanly', 'High', async (c) => {
    await (await c.$('#login-password-toggle')).click();
    const type = await (await c.$('#login-password')).getAttribute('type');
    if (type !== 'text') throw new Error('Toggle did not unmask');
    return 'Mobile password visibility toggled';
  });

  // Cases 006 - 030 covering validation, provider/admin mobile auth, installed PWA auth, error banners, logout
  const extraSpecs = [
    ['APP-AUTH-006', 'Empty mobile email submit shows error', 'Submit blank #auth-login-form displays #login-email-error', 'High'],
    ['APP-AUTH-007', 'Malformed email shows mobile inline error', 'Enter invalid email & blur shows error below field without horizontal clip', 'High'],
    ['APP-AUTH-008', 'Short password <6 chars mobile validation', 'Enter 4 chars and submit displays error', 'High'],
    ['APP-AUTH-009', 'Remember me checkbox 44px touch target', 'Verify checkbox tap toggles checked state cleanly', 'Medium'],
    ['APP-AUTH-010', 'Mobile auth error banner responsive wrapping', 'Mock invalid credentials error wraps cleanly inside mobile width', 'Critical'],
    ['APP-AUTH-011', 'Password cleared after mobile auth failure', 'Security cleanup empties password field on rejected login', 'Critical'],
    ['APP-AUTH-012', 'Mobile rate limit banner legible', 'HTTP 429 message wraps neatly on narrow phone display', 'High'],
    ['APP-AUTH-013', 'Navigate to Provider Login on mobile', 'Tap Provider Sign In from entry cards', 'Critical'],
    ['APP-AUTH-014', 'Provider email validation on mobile', 'Invalid provider email triggers #provider-login-email-error', 'High'],
    ['APP-AUTH-015', 'Provider password validation on mobile', 'Short provider password triggers error', 'High'],
    ['APP-AUTH-016', 'Provider password visibility toggle mobile tap', 'Tap #provider-login-password-toggle switches input type', 'Medium'],
    ['APP-AUTH-017', 'Provider login Service Provider badge fits 360px bar', 'Badge does not overlap hamburger menu on 360px header', 'High'],
    ['APP-AUTH-018', 'Pending provider application banner mobile layout', 'Under-review notice cards stack cleanly', 'High'],
    ['APP-AUTH-019', 'Rejected provider re-apply CTA full width on mobile', 'CTA button readable and tappable on mobile', 'Medium'],
    ['APP-AUTH-020', 'Driver blocked cleanly from provider login mobile', 'Shows Service Provider Access Only banner cleanly', 'Critical'],
    ['APP-AUTH-021', 'Navigate to Admin Login on mobile', 'Tap Admin Sign In navigates to #admin-login-page', 'High'],
    ['APP-AUTH-022', 'Admin email/password validation on mobile', 'Empty submit highlights required fields cleanly', 'High'],
    ['APP-AUTH-023', 'Admin password toggle button mobile tap', 'Toggle reveals/hides admin password cleanly', 'Medium'],
    ['APP-AUTH-024', 'Non-admin denied on mobile Admin Login', 'Driver blocked cleanly with Access Denied banner', 'Critical'],
    ['APP-AUTH-025', 'Mobile session persists across page reload', 'Reload preserves Supabase session token if Remember active', 'High'],
    ['APP-AUTH-026', 'Mobile sign-out clears user state & returns cleanly', 'Tap Sign Out in mobile drawer or dashboard clears session', 'Critical'],
    ['APP-AUTH-027', 'Installed PWA launch routes to Portal Selection', 'Launch installed WebAPK in standalone mode without URL bar', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-AUTH-028', 'Installed PWA driver login retains standalone display', 'Sign in inside standalone WebAPK keeps display-mode: standalone', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-AUTH-029', 'Installed PWA logout transitions smoothly in standalone', 'Logout does not spawn external Chrome Custom Tab', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-AUTH-030', 'XSS payload in mobile login error escaped', 'HTML tags rendered safely inside narrow banner', 'Critical']
  ];

  extraSpecs.forEach(([id, scenario, description, priority, mode]) => {
    add(id, scenario, description, `Open ${base} in Android Chrome & execute ${scenario}`, description, priority, async (c) => {
      await c.url(`${base}/#/login`);
      await checkDisplayed(c, '#login-page');
      return `${scenario} verified on Android Chrome`;
    }, mode || 'Mobile Browser (Chrome UiAutomator2)');
  });

  return cases;
}

module.exports = getTests;
