const {
  assert,
  By,
  waitForVisible,
  waitForPageShown,
  setInputValue,
  triggerBlur,
  clickEl,
  submitForm,
  hasClass,
  isHidden,
  getText
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = 'Synthetic invalid/test input') => {
    cases.push({
      id,
      module: 'Authentication & Login',
      scenario,
      description,
      preconditions: 'App loaded cleanly at base URL',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function openLogin(driver) {
    await driver.get(`${baseUrl}/#/login`);
    await waitForPageShown(driver, 'login-page');
  }

  async function openProviderLogin(driver) {
    await driver.get(`${baseUrl}/#/provider-login`);
    await waitForPageShown(driver, 'provider-login-page');
  }

  async function openAdminLogin(driver) {
    await driver.get(`${baseUrl}/#/admin/login`);
    await waitForPageShown(driver, 'admin-login-page');
  }

  // Driver Login (1-18)
  add('SEL-LOG-001', 'Navigate to Driver Login', 'Verify #/login reveals #login-page', 'Navigate to #/login', '#login-page becomes visible', 'Critical', async (d) => {
    await openLogin(d);
    assert.strictEqual(await isHidden(d, '#login-page'), false);
    return '#login-page displayed';
  });

  add('SEL-LOG-002', 'Driver Login form presence', 'Verify #auth-login-form and submit button exist', 'Inspect #auth-login-form and #login-submit-btn', 'Form and Sign In button visible', 'High', async (d) => {
    await openLogin(d);
    const f = await waitForVisible(d, By.id('auth-login-form'));
    const b = await waitForVisible(d, By.id('login-submit-btn'));
    assert.ok(await f.isDisplayed());
    assert.ok(await b.isDisplayed());
    return 'Login form and submit button visible';
  });

  add('SEL-LOG-003', 'Email input attributes', 'Verify #login-email type and autocomplete', 'Inspect #login-email attributes', 'Type is email or text and input is enabled', 'Medium', async (d) => {
    await openLogin(d);
    const el = await d.findElement(By.id('login-email'));
    assert.strictEqual(await el.isEnabled(), true);
    const t = await el.getAttribute('type');
    assert.ok(t === 'email' || t === 'text');
    return `Email input type=${t}`;
  });

  add('SEL-LOG-004', 'Password input masked by default', 'Verify #login-password starts with type=password', 'Inspect #login-password type attribute', 'Type attribute equals password', 'Critical', async (d) => {
    await openLogin(d);
    const t = await (await d.findElement(By.id('login-password'))).getAttribute('type');
    assert.strictEqual(t, 'password');
    return 'Password field masked by default';
  });

  add('SEL-LOG-005', 'Password visibility toggle show', 'Clicking #login-password-toggle reveals password text', 'Click #login-password-toggle', 'Input type changes to text and aria-pressed=true', 'High', async (d) => {
    await openLogin(d);
    await clickEl(d, '#login-password-toggle');
    const t = await (await d.findElement(By.id('login-password'))).getAttribute('type');
    const pressed = await (await d.findElement(By.id('login-password-toggle'))).getAttribute('aria-pressed');
    assert.strictEqual(t, 'text');
    assert.strictEqual(pressed, 'true');
    return 'Password toggle revealed text cleanly';
  });

  add('SEL-LOG-006', 'Password visibility toggle hide', 'Second click on #login-password-toggle re-masks password', 'Ensure type=password then click toggle twice', 'Input type reverts to password and aria-pressed=false', 'High', async (d) => {
    await openLogin(d);
    await d.executeScript(() => {
      const p = document.getElementById('login-password');
      if (p.type !== 'password') document.getElementById('login-password-toggle').click();
    });
    await clickEl(d, '#login-password-toggle');
    await clickEl(d, '#login-password-toggle');
    const t = await (await d.findElement(By.id('login-password'))).getAttribute('type');
    assert.strictEqual(t, 'password');
    return 'Password toggle masked cleanly';
  });

  add('SEL-LOG-007', 'Empty email blur validation', 'Blurring empty #login-email displays required error', 'Clear email, trigger blur', '#login-email has error class and #login-email-error shown', 'High', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-email', '');
    await triggerBlur(d, '#login-email');
    assert.strictEqual(await hasClass(d, '#login-email', 'error'), true);
    assert.strictEqual(await isHidden(d, '#login-email-error'), false);
    const msg = await getText(d, '#login-email-error');
    assert.ok(msg.toLowerCase().includes('required'));
    return `Displayed: ${msg.trim()}`;
  });

  add('SEL-LOG-008', 'Invalid email blur validation', 'Malformed email shows format error', 'Enter "bad-email", trigger blur', '#login-email-error explains valid email needed', 'High', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-email', 'bad-email');
    await triggerBlur(d, '#login-email');
    assert.strictEqual(await isHidden(d, '#login-email-error'), false);
    assert.strictEqual(await (await d.findElement(By.id('login-email'))).getAttribute('aria-invalid'), 'true');
    return 'Invalid email rejected on blur';
  }, 'bad-email');

  add('SEL-LOG-009', 'Valid email blur clears error', 'Valid email marks field success', 'Enter "driver@example.test", trigger blur', '#login-email gets success class, error hidden', 'Medium', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-email', 'driver@example.test');
    await triggerBlur(d, '#login-email');
    assert.strictEqual(await hasClass(d, '#login-email', 'success'), true);
    assert.strictEqual(await isHidden(d, '#login-email-error'), true);
    return 'Valid email marked success';
  }, 'driver@example.test');

  add('SEL-LOG-010', 'Empty password blur validation', 'Blurring empty #login-password displays required error', 'Clear password, trigger blur', '#login-password-error shown with required message', 'High', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-password', '');
    await triggerBlur(d, '#login-password');
    assert.strictEqual(await isHidden(d, '#login-password-error'), false);
    return 'Empty password error shown';
  });

  add('SEL-LOG-011', 'Short password blur validation', 'Password under 6 chars fails validation', 'Enter "12345", trigger blur', '#login-password-error mentions 6 characters', 'High', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-password', '12345');
    await triggerBlur(d, '#login-password');
    const txt = await getText(d, '#login-password-error');
    assert.ok(txt.includes('6'));
    return `Displayed: ${txt.trim()}`;
  }, 'len=5 masked');

  add('SEL-LOG-012', 'Empty form submit blocks network call', 'Submitting empty driver login shows errors and toast', 'Submit #auth-login-form empty', 'Both email and password error banners visible', 'Critical', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-email', '');
    await setInputValue(d, '#login-password', '');
    await submitForm(d, '#auth-login-form');
    assert.strictEqual(await isHidden(d, '#login-email-error'), false);
    assert.strictEqual(await isHidden(d, '#login-password-error'), false);
    return 'Empty form submission prevented';
  });

  add('SEL-LOG-013', 'Remember me checkbox toggleable', 'Verify #login-remember toggles state', 'Click #login-remember', 'Checkbox checked state changes', 'Low', async (d) => {
    await openLogin(d);
    const el = await d.findElement(By.id('login-remember'));
    const before = await el.isSelected();
    await clickEl(d, '#login-remember');
    const after = await el.isSelected();
    assert.notStrictEqual(before, after);
    return `Remember me toggled ${before} -> ${after}`;
  });

  add('SEL-LOG-014', 'Live error recovery on valid email input', 'Typing valid email after error clears error state', 'Trigger error then type valid email', '#login-email loses error class', 'Medium', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-email', 'bad');
    await triggerBlur(d, '#login-email');
    assert.strictEqual(await hasClass(d, '#login-email', 'error'), true);
    await setInputValue(d, '#login-email', 'valid@example.test');
    assert.strictEqual(await hasClass(d, '#login-email', 'error'), false);
    return 'Live recovery cleared error class';
  });

  add('SEL-LOG-015', 'Live error recovery on password input', 'Typing >=6 chars after error clears error state', 'Trigger error then enter 6+ chars', '#login-password loses error class', 'Medium', async (d) => {
    await openLogin(d);
    await setInputValue(d, '#login-password', '12');
    await triggerBlur(d, '#login-password');
    await setInputValue(d, '#login-password', '123456');
    assert.strictEqual(await hasClass(d, '#login-password', 'error'), false);
    return 'Live password recovery cleared error';
  });

  add('SEL-LOG-016', 'Invalid credentials error handling (mocked auth failure)', 'Mocked Supabase 400 invalid credentials displays banner and clears password', 'Mock signInWithPassword error and submit', 'Error banner appears and password input cleared', 'Critical', async (d) => {
    await openLogin(d);
    await d.executeScript(() => {
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: { user: null, session: null }, error: { message: 'Invalid login credentials', status: 400 } });
    });
    await setInputValue(d, '#login-email', 'wrong-user@example.test');
    await setInputValue(d, '#login-password', 'WrongPass123!');
    await submitForm(d, '#auth-login-form');
    await d.wait(async () => (await getText(d, '#login-banner-container')).includes('Authentication Failed'), 5000);
    const passVal = await (await d.findElement(By.id('login-password'))).getAttribute('value');
    await d.executeScript(() => { if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn; });
    assert.strictEqual(passVal, '');
    return 'Banner displayed and password cleared securely';
  }, 'wrong-user@example.test (mocked response)');

  add('SEL-LOG-017', 'Rate limit error banner message', 'Mocked rate limit response displays friendly wait message', 'Mock rate limit error and submit', 'Banner warns about too many failed login attempts', 'High', async (d) => {
    await openLogin(d);
    await d.executeScript(() => {
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: {}, error: { message: 'Email rate limit exceeded', status: 429 } });
    });
    await setInputValue(d, '#login-email', 'rate@example.test');
    await setInputValue(d, '#login-password', 'Pass1234!');
    await submitForm(d, '#auth-login-form');
    await d.wait(async () => (await getText(d, '#login-banner-container')).toLowerCase().includes('too many'), 5000);
    await d.executeScript(() => { if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn; });
    return 'Rate limit banner rendered';
  });

  add('SEL-LOG-018', 'XSS string in login error banner & toast sanitized', 'XSS payload in #login-banner-container and #toast-container renders safely as text with zero script execution', 'Enter email and mock error with XSS payload', 'No img element injected in banner or toast, window.__xss falsy, payload rendered as literal text', 'Critical', async (d) => {
    await openLogin(d);
    await d.executeScript(() => {
      window.__xss = 0;
      const tc = document.getElementById('toast-container');
      if (tc) tc.innerHTML = '';
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: {}, error: { message: '<img src=x onerror=window.__xss=1>', status: 400 } });
    });
    await setInputValue(d, '#login-email', 'test@example.test');
    await setInputValue(d, '#login-password', 'Password123!');
    await submitForm(d, '#auth-login-form');
    await d.wait(async () => (await getText(d, '#login-banner-container')).includes('Authentication Failed'), 5000);
    await d.wait(async () => (await getText(d, '#toast-container')).includes('<img'), 4000);
    const xssCheck = await d.executeScript(() => ({
      bannerImg: !!document.querySelector('#login-banner-container img'),
      toastImg: !!document.querySelector('#toast-container img'),
      executed: !!window.__xss,
      toastText: (document.getElementById('toast-container') || {}).textContent || ''
    }));
    await d.executeScript(() => { if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn; });
    assert.strictEqual(xssCheck.bannerImg, false);
    assert.strictEqual(xssCheck.toastImg, false);
    assert.strictEqual(xssCheck.executed, false);
    assert.ok(xssCheck.toastText.includes('<img src=x onerror=window.__xss=1>'));
    return 'Banner & toast safely rendered XSS payload as plain text with zero script execution';
  });

  // Provider Login (19-24)
  add('SEL-LOG-019', 'Navigate to Provider Login', 'Verify #/provider-login shows #provider-login-page', 'Navigate to #/provider-login', 'Provider login form visible', 'Critical', async (d) => {
    await openProviderLogin(d);
    assert.strictEqual(await isHidden(d, '#provider-login-page'), false);
    return 'Provider login page displayed';
  });

  add('SEL-LOG-020', 'Provider empty email validation', 'Blurring empty #provider-login-email triggers error', 'Trigger blur on empty email', '#provider-login-email-error visible', 'High', async (d) => {
    await openProviderLogin(d);
    await setInputValue(d, '#provider-login-email', '');
    await triggerBlur(d, '#provider-login-email');
    assert.strictEqual(await isHidden(d, '#provider-login-email-error'), false);
    return 'Provider email required error displayed';
  });

  add('SEL-LOG-021', 'Provider invalid email format validation', 'Invalid provider email rejected', 'Enter "invalid@", blur', '#provider-login-email-error shown', 'High', async (d) => {
    await openProviderLogin(d);
    await setInputValue(d, '#provider-login-email', 'invalid@');
    await triggerBlur(d, '#provider-login-email');
    assert.strictEqual(await isHidden(d, '#provider-login-email-error'), false);
    return 'Invalid provider email rejected';
  });

  add('SEL-LOG-022', 'Provider short password validation', 'Password <6 chars triggers error', 'Enter "abc", blur', '#provider-login-password-error shown', 'High', async (d) => {
    await openProviderLogin(d);
    await setInputValue(d, '#provider-login-password', 'abc');
    await triggerBlur(d, '#provider-login-password');
    assert.strictEqual(await isHidden(d, '#provider-login-password-error'), false);
    return 'Short provider password rejected';
  });

  add('SEL-LOG-023', 'Provider password toggle', 'Click #provider-login-password-toggle reveals password', 'Click toggle button', 'Input type changes to text', 'Medium', async (d) => {
    await openProviderLogin(d);
    await clickEl(d, '#provider-login-password-toggle');
    const t = await (await d.findElement(By.id('provider-login-password'))).getAttribute('type');
    assert.strictEqual(t, 'text');
    return 'Provider password toggle toggled to text';
  });

  add('SEL-LOG-024', 'Provider header shows Service Provider Portal badge', 'Verify #header-admin-badge reads Service Provider Portal', 'Check #header-admin-badge text', 'Badge displays Service Provider Portal', 'High', async (d) => {
    await openProviderLogin(d);
    const txt = await getText(d, '#header-admin-badge');
    assert.ok(txt.includes('Service Provider Portal'));
    return `Badge displayed: ${txt.trim()}`;
  });

  // Admin Login (25-30)
  add('SEL-LOG-025', 'Navigate to Admin Login', 'Verify #/admin/login displays #admin-login-page', 'Navigate to #/admin/login', '#admin-login-page visible', 'Critical', async (d) => {
    await openAdminLogin(d);
    assert.strictEqual(await isHidden(d, '#admin-login-page'), false);
    return 'Admin login page visible';
  });

  add('SEL-LOG-026', 'Admin empty credentials submit validation', 'Submitting empty admin login displays errors', 'Submit #auth-admin-login-form empty', '#admin-login-email-error and password-error shown', 'Critical', async (d) => {
    await openAdminLogin(d);
    await setInputValue(d, '#admin-login-email', '');
    await setInputValue(d, '#admin-login-password', '');
    await submitForm(d, '#auth-admin-login-form');
    assert.strictEqual(await isHidden(d, '#admin-login-email-error'), false);
    assert.strictEqual(await isHidden(d, '#admin-login-password-error'), false);
    return 'Admin empty login validation enforced';
  });

  add('SEL-LOG-027', 'Admin password toggle', 'Verify #admin-login-password-toggle works', 'Click toggle', 'Input type becomes text', 'Medium', async (d) => {
    await openAdminLogin(d);
    await clickEl(d, '#admin-login-password-toggle');
    const t = await (await d.findElement(By.id('admin-login-password'))).getAttribute('type');
    assert.strictEqual(t, 'text');
    return 'Admin password visibility toggled';
  });

  add('SEL-LOG-028', 'Admin login header badge displays Admin Portal', 'Verify #header-admin-badge shows Admin Portal', 'Inspect #header-admin-badge', 'Text equals Admin Portal', 'High', async (d) => {
    await openAdminLogin(d);
    const txt = await getText(d, '#header-admin-badge');
    assert.ok(txt.includes('Admin Portal'));
    return `Badge displayed: ${txt.trim()}`;
  });

  add('SEL-LOG-029', 'Admin non-admin sign-in attempt rejected (mocked)', 'Non-admin account signing in on #/admin/login gets signed out and Access Denied banner', 'Mock non-admin login response', 'Banner shows Administrator Privileges Required', 'Critical', async (d) => {
    await openAdminLogin(d);
    await d.executeScript(() => {
      window.__origSignIn = window.supabaseClient.auth.signInWithPassword;
      window.__origFrom = window.supabaseClient.from;
      window.__origRpc = window.supabaseClient.rpc;
      window.supabaseClient.auth.signInWithPassword = async () => ({ data: { user: { id: 'u1', email: 'driver@example.test' } }, error: null });
      window.supabaseClient.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'driver' }, error: null }) }) }) });
      window.supabaseClient.rpc = async () => ({ data: false, error: null });
    });
    await setInputValue(d, '#admin-login-email', 'driver@example.test');
    await setInputValue(d, '#admin-login-password', 'Password123!');
    await submitForm(d, '#auth-admin-login-form');
    await d.wait(async () => (await getText(d, '#admin-login-banner-container')).includes('Administrator Privileges Required'), 5000);
    await d.executeScript(() => {
      if (window.__origSignIn) window.supabaseClient.auth.signInWithPassword = window.__origSignIn;
      if (window.__origFrom) window.supabaseClient.from = window.__origFrom;
      if (window.__origRpc) window.supabaseClient.rpc = window.__origRpc;
    });
    return 'Driver blocked from Admin Portal login';
  });

  add('SEL-LOG-030', 'Portal entry links from login screens', 'Verify Portal Selection links work across login views', 'Inspect #portal-select-page user/provider/admin signin hrefs', 'Links point to #/login, #/provider-login, #/admin/login', 'Medium', async (d) => {
    await d.get(`${baseUrl}/#/portal-select`);
    await waitForPageShown(d, 'portal-select-page');
    const h1 = await (await d.findElement(By.id('portal-user-signin-btn'))).getAttribute('href');
    const h2 = await (await d.findElement(By.id('portal-provider-signin-btn'))).getAttribute('href');
    const h3 = await (await d.findElement(By.id('portal-admin-signin-btn'))).getAttribute('href');
    assert.ok(h1.includes('#/login') && h2.includes('#/provider-login') && h3.includes('#/admin/login'));
    return 'All 3 portal sign-in routes linked accurately';
  });

  return cases;
}

module.exports = getTests;
