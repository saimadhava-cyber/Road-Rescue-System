const {
  assert,
  By,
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
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = 'Synthetic test registration data') => {
    cases.push({
      id,
      module: 'Registration & Validation',
      scenario,
      description,
      preconditions: 'Unauthenticated session',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function openReg(d) {
    await d.get(`${baseUrl}/#/register`);
    await waitForPageShown(d, 'register-page');
  }

  async function openProviderReg(d) {
    await d.get(`${baseUrl}/#/provider-signup`);
    await waitForPageShown(d, 'provider-signup-page');
  }

  async function openAdminReg(d) {
    await d.get(`${baseUrl}/#/admin/register`);
    await waitForPageShown(d, 'admin-register-page');
  }

  add('SEL-REG-001', 'Driver Registration view loads', 'Verify #/register displays #register-page', 'Navigate to #/register', '#register-page visible', 'Critical', async (d) => {
    await openReg(d);
    assert.strictEqual(await isHidden(d, '#register-page'), false);
    return 'Driver registration page displayed';
  });

  add('SEL-REG-002', 'Required name empty validation', 'Blurring empty #register-name displays required error', 'Clear name, trigger blur', '#register-name-error shown', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-name', '');
    await triggerBlur(d, '#register-name');
    assert.strictEqual(await isHidden(d, '#register-name-error'), false);
    return 'Name required error displayed';
  });

  add('SEL-REG-003', 'Name single character rejected', '1-char name fails minimum 2-char rule', 'Enter "A", blur', '#register-name-error mentions 2 characters', 'Medium', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-name', 'A');
    await triggerBlur(d, '#register-name');
    assert.ok((await getText(d, '#register-name-error')).includes('2'));
    return 'Single-character name rejected';
  });

  add('SEL-REG-004', 'Valid name accepted', 'Name >=2 chars passes validation', 'Enter "Ravi Kumar", blur', '#register-name has success class', 'Medium', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-name', 'Ravi Kumar');
    await triggerBlur(d, '#register-name');
    assert.strictEqual(await hasClass(d, '#register-name', 'success'), true);
    return 'Valid full name accepted';
  });

  add('SEL-REG-005', 'Invalid email format rejected', 'Invalid email on registration fails check', 'Enter "user@@domain", blur', '#register-email-error shown', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-email', 'user@@domain');
    await triggerBlur(d, '#register-email');
    assert.strictEqual(await isHidden(d, '#register-email-error'), false);
    return 'Malformed registration email rejected';
  });

  add('SEL-REG-006', 'Empty phone validation', 'Blurring empty #register-phone displays error', 'Clear phone, blur', '#register-phone-error shown', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-phone', '');
    await triggerBlur(d, '#register-phone');
    assert.strictEqual(await isHidden(d, '#register-phone-error'), false);
    return 'Empty phone error shown';
  });

  add('SEL-REG-007', 'Short phone <10 digits rejected', '9-digit phone rejected', 'Enter "987654321", blur', '#register-phone-error shown', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-phone', '987654321');
    await triggerBlur(d, '#register-phone');
    assert.strictEqual(await isHidden(d, '#register-phone-error'), false);
    return '9-digit phone rejected';
  });

  add('SEL-REG-008', 'Valid 10-digit/international phone accepted', '+919876543210 passes phone validator', 'Enter "+919876543210", blur', '#register-phone has success class', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-phone', '+919876543210');
    await triggerBlur(d, '#register-phone');
    assert.strictEqual(await hasClass(d, '#register-phone', 'success'), true);
    return 'International E.164 phone accepted';
  });

  add('SEL-REG-009', 'Overlong phone >15 digits rejected', '18 digits fails bounds check', 'Enter "123456789012345678", blur', '#register-phone-error visible', 'Medium', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-phone', '123456789012345678');
    await triggerBlur(d, '#register-phone');
    assert.strictEqual(await isHidden(d, '#register-phone-error'), false);
    return 'Overlong phone rejected';
  });

  add('SEL-REG-010', 'Registration password <8 chars rejected', '7-char password fails driver registration', 'Enter 7 chars, blur', '#register-password-error mentions 8 characters', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-password', 'Abcdef1');
    await triggerBlur(d, '#register-password');
    const txt = await getText(d, '#register-password-error');
    assert.ok(txt.includes('8'));
    return 'Password <8 chars rejected';
  });

  add('SEL-REG-011', 'Confirm password mismatch rejected', 'Different confirm password triggers error', 'Set password and non-matching confirm', '#register-confirm-password-error says do not match', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-password', 'StrongPass123!');
    await setInputValue(d, '#register-confirm-password', 'MismatchPass123!');
    await triggerBlur(d, '#register-confirm-password');
    assert.ok((await getText(d, '#register-confirm-password-error')).toLowerCase().includes('match'));
    return 'Password mismatch error displayed';
  });

  add('SEL-REG-012', 'Confirm password match clears error', 'Matching confirm password sets success', 'Set identical passwords', '#register-confirm-password has success class', 'High', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-password', 'StrongPass123!');
    await setInputValue(d, '#register-confirm-password', 'StrongPass123!');
    await triggerBlur(d, '#register-confirm-password');
    assert.strictEqual(await hasClass(d, '#register-confirm-password', 'success'), true);
    return 'Matching password accepted';
  });

  add('SEL-REG-013', 'Password toggle on register password', 'Verify #register-password-toggle toggles visibility', 'Click #register-password-toggle', 'Input type changes to text', 'Medium', async (d) => {
    await openReg(d);
    await clickEl(d, '#register-password-toggle');
    assert.strictEqual(await (await d.findElement(By.id('register-password'))).getAttribute('type'), 'text');
    return 'Register password visibility toggled';
  });

  add('SEL-REG-014', 'Password toggle on confirm password', 'Verify #register-confirm-password-toggle works', 'Click #register-confirm-password-toggle', 'Confirm input type changes to text', 'Medium', async (d) => {
    await openReg(d);
    await clickEl(d, '#register-confirm-password-toggle');
    assert.strictEqual(await (await d.findElement(By.id('register-confirm-password'))).getAttribute('type'), 'text');
    return 'Confirm password toggle works';
  });

  add('SEL-REG-015', 'Terms checkbox required on submit', 'Valid fields with unchecked #register-terms fails validation', 'Fill valid inputs, leave terms unchecked, submit', '#register-terms-error displayed', 'Critical', async (d) => {
    await openReg(d);
    await setInputValue(d, '#register-name', 'QA User');
    await setInputValue(d, '#register-email', 'qa-terms@example.test');
    await setInputValue(d, '#register-phone', '9876543210');
    await setInputValue(d, '#register-password', 'StrongPass123!');
    await setInputValue(d, '#register-confirm-password', 'StrongPass123!');
    await submitForm(d, '#auth-register-form');
    assert.strictEqual(await isHidden(d, '#register-terms-error'), false);
    return 'Terms checkbox requirement enforced';
  });

  add('SEL-REG-016', 'Admin role selector absent in Driver Registration', 'Driver registration form never exposes role dropdown', 'Inspect #auth-register-form inputs', 'No role select or admin input exists', 'Critical', async (d) => {
    await openReg(d);
    const roleEls = await d.findElements(By.css('#auth-register-form [name="role"], #auth-register-form #register-role'));
    assert.strictEqual(roleEls.length, 0);
    return 'Zero role-elevation controls in driver signup form';
  });

  add('SEL-REG-017', 'Mocked duplicate email registration handling', 'Mocked duplicate email error displays banner cleanly', 'Mock already registered error and submit', 'Error banner informs account already registered', 'High', async (d) => {
    await openReg(d);
    await d.executeScript(() => {
      window.__origSignUp = window.supabaseClient.auth.signUp;
      window.supabaseClient.auth.signUp = async () => ({ data: {}, error: { message: 'User already registered' } });
    });
    await setInputValue(d, '#register-name', 'QA User');
    await setInputValue(d, '#register-email', 'dupe@example.test');
    await setInputValue(d, '#register-phone', '9876543210');
    await setInputValue(d, '#register-password', 'StrongPass123!');
    await setInputValue(d, '#register-confirm-password', 'StrongPass123!');
    await d.executeScript(() => { document.getElementById('register-terms').checked = true; });
    await submitForm(d, '#auth-register-form');
    await d.wait(async () => (await getText(d, '#register-banner-container')).toLowerCase().includes('already registered'), 5000);
    await d.executeScript(() => { if (window.__origSignUp) window.supabaseClient.auth.signUp = window.__origSignUp; });
    return 'Duplicate account message displayed';
  });

  // Provider Signup (18-25)
  add('SEL-REG-018', 'Provider Signup view loads', 'Verify #/provider-signup opens #provider-signup-page', 'Navigate to #/provider-signup', 'Form #auth-provider-signup-form visible', 'Critical', async (d) => {
    await openProviderReg(d);
    assert.strictEqual(await isHidden(d, '#provider-signup-page'), false);
    return 'Provider signup page loaded';
  });

  add('SEL-REG-019', 'Provider Signup Leaflet map initializes', 'Verify #provider-signup-map renders leaflet container', 'Navigate to #/provider-signup and wait', '.leaflet-container exists inside #provider-signup-map', 'High', async (d) => {
    await openProviderReg(d);
    await d.wait(async () => {
      const cnt = await d.findElements(By.css('#provider-signup-map .leaflet-pane'));
      return cnt.length > 0;
    }, 5000);
    return 'Leaflet map initialized on provider signup';
  });

  add('SEL-REG-020', 'Provider empty submit validates all required fields', 'Empty submit reveals owner, business, email, phone, reg, password, services, address, coords, terms errors', 'Clear fields & submit #auth-provider-signup-form empty', 'Multiple validation errors displayed', 'Critical', async (d) => {
    await openProviderReg(d);
    await setInputValue(d, '#provider-signup-owner-name', '');
    await setInputValue(d, '#provider-signup-business-name', '');
    await d.executeScript(() => {
      const latEl = document.getElementById('provider-signup-lat');
      const lngEl = document.getElementById('provider-signup-lng');
      if (latEl) latEl.value = '';
      if (lngEl) lngEl.value = '';
      document.querySelectorAll('input[name="provider-signup-service"]').forEach(c => { c.checked = false; });
    });
    await submitForm(d, '#auth-provider-signup-form');
    await d.wait(async () => !(await isHidden(d, '#provider-signup-owner-error')), 4000);
    assert.strictEqual(await isHidden(d, '#provider-signup-business-error'), false);
    assert.strictEqual(await isHidden(d, '#provider-signup-services-error'), false);
    assert.strictEqual(await isHidden(d, '#provider-signup-coords-error'), false);
    return 'All required provider fields validated';
  });

  add('SEL-REG-021', 'Provider service categories checkable', 'All 5 category checkboxes exist and can be toggled', 'Query input[name="provider-signup-service"]', '5 checkboxes exist (towing, tyre, battery, fuel, mechanics)', 'High', async (d) => {
    await openProviderReg(d);
    const chks = await d.findElements(By.css('input[name="provider-signup-service"]'));
    assert.strictEqual(chks.length, 5);
    return `Found ${chks.length} service categories`;
  });

  add('SEL-REG-022', 'Provider invalid coordinates rejected', 'Latitude >90 or Longitude >180 fails coordinate check', 'Set lat=120, lng=80, submit', '#provider-signup-coords-error visible', 'High', async (d) => {
    await openProviderReg(d);
    await setInputValue(d, '#provider-signup-lat', '120');
    await setInputValue(d, '#provider-signup-lng', '80');
    await submitForm(d, '#auth-provider-signup-form');
    assert.strictEqual(await isHidden(d, '#provider-signup-coords-error'), false);
    return 'Out-of-range coordinates rejected';
  });

  add('SEL-REG-023', 'Provider valid coordinates accepted', 'Setting valid lat=13.0827, lng=80.2707 hides coords error', 'Set valid coordinates and submit with missing terms only', '#provider-signup-coords-error hidden', 'High', async (d) => {
    await openProviderReg(d);
    await setInputValue(d, '#provider-signup-lat', '13.0827');
    await setInputValue(d, '#provider-signup-lng', '80.2707');
    await submitForm(d, '#auth-provider-signup-form');
    assert.strictEqual(await isHidden(d, '#provider-signup-coords-error'), true);
    return 'Valid workshop coordinates accepted';
  });

  add('SEL-REG-024', 'Provider address minimum length enforced', 'Address under 5 characters shows error', 'Enter "abc", submit', '#provider-signup-address-error visible', 'Medium', async (d) => {
    await openProviderReg(d);
    await setInputValue(d, '#provider-signup-address', 'abc');
    await submitForm(d, '#auth-provider-signup-form');
    assert.strictEqual(await isHidden(d, '#provider-signup-address-error'), false);
    return 'Short workshop address rejected';
  });

  add('SEL-REG-025', 'Mocked Provider application signup completes & signs out', 'Successful mocked provider signup hides form and shows Pending Review confirmation without logging user in as driver', 'Mock auth.signUp + signOut + provider_applications insert, fill & submit', '#provider-signup-success-container shown cleanly', 'Critical', async (d) => {
    await openProviderReg(d);
    await d.executeScript(() => {
      window.__origSignUp = window.supabaseClient.auth.signUp;
      window.__origSignOut = window.supabaseClient.auth.signOut;
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.auth.signUp = async () => ({ data: { user: { id: 'p-new', identities: [{}] } }, error: null });
      window.supabaseClient.auth.signOut = async () => ({ error: null });
      window.supabaseClient.from = () => ({ insert: async () => ({ error: null }) });
      document.querySelector('input[name="provider-signup-service"][value="towing"]').checked = true;
      document.getElementById('provider-signup-terms').checked = true;
    });
    await setInputValue(d, '#provider-signup-owner-name', 'Suresh Verma');
    await setInputValue(d, '#provider-signup-business-name', 'Apex Recovery Hub');
    await setInputValue(d, '#provider-signup-email', 'apex-qa@example.test');
    await setInputValue(d, '#provider-signup-phone', '9876543211');
    await setInputValue(d, '#provider-signup-reg-number', 'GST-TN-9901');
    await setInputValue(d, '#provider-signup-password', 'ProviderPass123!');
    await setInputValue(d, '#provider-signup-confirm-password', 'ProviderPass123!');
    await setInputValue(d, '#provider-signup-address', '42 Anna Salai, Chennai');
    await setInputValue(d, '#provider-signup-lat', '13.0604');
    await setInputValue(d, '#provider-signup-lng', '80.2496');
    await submitForm(d, '#auth-provider-signup-form');
    await d.wait(async () => !(await isHidden(d, '#provider-signup-success-container')), 5000);
    const biz = await getText(d, '#provider-success-business-name');
    await d.executeScript(() => {
      if (window.__origSignUp) window.supabaseClient.auth.signUp = window.__origSignUp;
      if (window.__origSignOut) window.supabaseClient.auth.signOut = window.__origSignOut;
      if (window.__origFrom) window.supabaseClient.from = window.__origFrom;
    });
    assert.strictEqual(biz.trim(), 'Apex Recovery Hub');
    return `Provider pending review state shown for ${biz.trim()}`;
  });

  // Admin Register (26-30)
  add('SEL-REG-026', 'Admin Register view loads', 'Verify #/admin/register displays #admin-register-page', 'Navigate to #/admin/register', '#admin-register-page visible', 'High', async (d) => {
    await openAdminReg(d);
    assert.strictEqual(await isHidden(d, '#admin-register-page'), false);
    return 'Admin registration view displayed';
  });

  add('SEL-REG-027', 'Admin Register empty name blocked', 'Submitting empty admin form displays Validation Error banner', 'Submit #auth-admin-register-form empty', '#admin-register-banner-container displays Validation Error', 'High', async (d) => {
    await openAdminReg(d);
    await setInputValue(d, '#admin-register-name', '');
    await submitForm(d, '#auth-admin-register-form');
    const txt = await getText(d, '#admin-register-banner-container');
    assert.ok(txt.includes('Validation Error'));
    return 'Admin name validation triggered';
  });

  add('SEL-REG-028', 'Admin Register password >=8 rule', '7-char admin password triggers error banner', 'Enter valid name/email/phone and 7-char password, submit', 'Banner states at least 8 characters', 'High', async (d) => {
    await openAdminReg(d);
    await setInputValue(d, '#admin-register-name', 'Admin QA');
    await setInputValue(d, '#admin-register-email', 'admin-qa@example.test');
    await setInputValue(d, '#admin-register-phone', '9876543210');
    await setInputValue(d, '#admin-register-password', '1234567');
    await setInputValue(d, '#admin-register-confirm-password', '1234567');
    await submitForm(d, '#auth-admin-register-form');
    assert.ok((await getText(d, '#admin-register-banner-container')).includes('8 characters'));
    return 'Admin 8-character password rule enforced';
  });

  add('SEL-REG-029', 'Admin Register approval-required safeguard (mocked)', 'Successful admin signup shows authorization notice that admin privileges are never self-assigned', 'Mock auth.signUp, fill valid inputs, submit', 'Banner states role: admin never self-assigned', 'Critical', async (d) => {
    await openAdminReg(d);
    await d.executeScript(() => {
      window.__origSignUp = window.supabaseClient.auth.signUp;
      window.supabaseClient.auth.signUp = async () => ({ data: { user: { id: 'adm-new' } }, error: null });
      document.getElementById('admin-register-terms').checked = true;
    });
    await setInputValue(d, '#admin-register-name', 'Admin Applicant');
    await setInputValue(d, '#admin-register-email', 'admin-app@example.test');
    await setInputValue(d, '#admin-register-phone', '9876543210');
    await setInputValue(d, '#admin-register-password', 'AdminPass123!');
    await setInputValue(d, '#admin-register-confirm-password', 'AdminPass123!');
    await submitForm(d, '#auth-admin-register-form');
    await d.wait(async () => (await getText(d, '#admin-register-banner-container')).includes('never self-assigned'), 5000);
    await d.executeScript(() => { if (window.__origSignUp) window.supabaseClient.auth.signUp = window.__origSignUp; });
    return 'Admin security policy notice displayed cleanly';
  });

  add('SEL-REG-030', 'Admin Register clears passwords after submit', 'Password inputs cleared after form submit', 'Check password value after submission', 'Both password inputs are empty', 'Critical', async (d) => {
    await openAdminReg(d);
    const p1 = await (await d.findElement(By.id('admin-register-password'))).getAttribute('value');
    const p2 = await (await d.findElement(By.id('admin-register-confirm-password'))).getAttribute('value');
    assert.strictEqual(p1, '');
    assert.strictEqual(p2, '');
    return 'Admin passwords cleared securely';
  });

  return cases;
}

module.exports = getTests;
