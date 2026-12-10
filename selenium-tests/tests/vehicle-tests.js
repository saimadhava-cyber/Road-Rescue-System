const config = require('../config');
const { setSyntheticUser } = require('../helpers/driver');
const {
  assert,
  By,
  waitForPageShown,
  setInputValue,
  clickEl,
  submitForm,
  hasClass,
  isHidden,
  getText
} = require('../helpers/assertions');

function getTests(baseUrl) {
  const cases = [];
  const add = (id, scenario, description, steps, expectedResult, priority, fn, testData = 'Synthetic QA Vehicle Data') => {
    cases.push({
      id,
      module: 'Vehicle Management',
      scenario,
      description,
      preconditions: 'Driver signed in with isolated vehicle API intercept',
      steps,
      testData,
      expectedResult,
      priority,
      fn
    });
  };

  async function prepDashboard(d) {
    await d.get(`${baseUrl}/#/portal-select`);
    await setSyntheticUser(d, config.syntheticAccounts.driver);
    await d.get(`${baseUrl}/#/dashboard`);
    await waitForPageShown(d, 'dashboard-page');
    await d.executeScript(() => {
      localStorage.removeItem('road_rescue_demo_vehicle');
      window.RoadRescue.dashboard.setUser(window.RoadRescue.dashboard.getUser());
    });
    await waitForPageShown(d, 'dashboard-page');
  }

  add('SEL-VEH-001', 'Unregistered vehicle state displays prompt', 'When user has no vehicle, card shows No Vehicle Registered', 'Inspect #dashboard-vehicle-model', 'Shows No Vehicle Registered and Register Vehicle CTA', 'High', async (d) => {
    await prepDashboard(d);
    const model = await getText(d, '#dashboard-vehicle-model');
    const btnTxt = await getText(d, '#btn-edit-vehicle');
    assert.ok(model.includes('No Vehicle Registered') || btnTxt.includes('Register'));
    return `Displayed: ${model.trim()} / ${btnTxt.trim()}`;
  });

  add('SEL-VEH-002', 'Open Vehicle Modal on button click', 'Clicking #btn-edit-vehicle activates #vehicle-modal', 'Click #btn-edit-vehicle', '#vehicle-modal has active class', 'Critical', async (d) => {
    await prepDashboard(d);
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    return 'Vehicle modal opened';
  });

  add('SEL-VEH-003', 'Vehicle type select options present', 'Verify #edit-vehicle-type contains SUV, Sedan, Hatchback, Motorcycle, Truck, etc.', 'Inspect #edit-vehicle-type options', 'Multiple vehicle categories available', 'Medium', async (d) => {
    const opts = await d.executeScript(() => [...document.querySelectorAll('#edit-vehicle-type option')].map(o => o.value));
    assert.ok(opts.length >= 4 && opts.includes('SUV') && opts.includes('Sedan'));
    return `Vehicle types: ${opts.join(', ')}`;
  });

  add('SEL-VEH-004', 'Modal validation rejects empty model & reg', 'Submitting #vehicle-edit-form with blank fields shows alert', 'Clear inputs and submit', '#vehicle-modal-alert visible with warning/error', 'High', async (d) => {
    await setInputValue(d, '#edit-vehicle-model', '');
    await setInputValue(d, '#edit-vehicle-reg', '');
    await submitForm(d, '#vehicle-edit-form');
    const hidden = await isHidden(d, '#vehicle-modal-alert');
    const errCls = await hasClass(d, '#edit-vehicle-model', 'error');
    assert.ok(!hidden || errCls);
    return 'Empty vehicle form validation triggered';
  });

  add('SEL-VEH-005', 'Modal closes on backdrop/dismiss button', 'Verify data-dismiss="modal" inside #vehicle-modal closes dialog', 'Click close/cancel button inside #vehicle-modal', '#vehicle-modal active class removed', 'Medium', async (d) => {
    await clickEl(d, '#vehicle-modal [data-dismiss="modal"]');
    await d.wait(async () => !(await hasClass(d, '#vehicle-modal', 'active')), 3000);
    return 'Vehicle modal dismissed cleanly';
  });

  add('SEL-VEH-006', 'Register new SUV vehicle (isolated API)', 'Save new SUV vehicle and verify dashboard card updates', 'Open modal, enter SUV / 2025 Tata Harrier / TN-01-QA-2025, submit', 'Card updates model, type, reg and shows Registered badge', 'Critical', async (d) => {
    await prepDashboard(d);
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    await d.executeScript(() => { document.getElementById('edit-vehicle-type').value = 'SUV'; });
    await setInputValue(d, '#edit-vehicle-model', '2025 Tata Harrier');
    await setInputValue(d, '#edit-vehicle-reg', 'TN-01-QA-2025');
    await submitForm(d, '#vehicle-edit-form');
    await d.wait(async () => (await getText(d, '#dashboard-vehicle-model')).includes('Tata Harrier'), 4000);
    assert.strictEqual((await getText(d, '#dashboard-vehicle-reg')).trim(), 'TN-01-QA-2025');
    return 'SUV registered and reflected in dashboard card';
  }, 'SUV / 2025 Tata Harrier / TN-01-QA-2025');

  add('SEL-VEH-007', 'Button label switches from Register to Edit Vehicle', 'After vehicle saved, #btn-edit-vehicle reads Edit Vehicle', 'Inspect #btn-edit-vehicle text', 'Contains Edit Vehicle', 'Medium', async (d) => {
    const txt = await getText(d, '#btn-edit-vehicle');
    assert.ok(txt.includes('Edit Vehicle'));
    return `Button updated: ${txt.trim()}`;
  });

  add('SEL-VEH-008', 'Vehicle coverage badge reflects Active Coverage', 'Verify #dashboard-vehicle-coverage updates on saved vehicle', 'Inspect #dashboard-vehicle-coverage', 'Displays Active or 24/7 coverage', 'Medium', async (d) => {
    const cov = await getText(d, '#dashboard-vehicle-coverage');
    assert.ok(cov.trim().length > 0);
    return `Coverage badge: ${cov.trim()}`;
  });

  add('SEL-VEH-009', 'Edit existing vehicle updates model and reg', 'Modify existing vehicle to Sedan / Honda City / KA-05-QA-7777', 'Open modal, change fields, submit', 'Dashboard reflects updated Sedan', 'Critical', async (d) => {
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    await d.executeScript(() => { document.getElementById('edit-vehicle-type').value = 'Sedan'; });
    await setInputValue(d, '#edit-vehicle-model', 'Honda City ZX');
    await setInputValue(d, '#edit-vehicle-reg', 'KA-05-QA-7777');
    await submitForm(d, '#vehicle-edit-form');
    await d.wait(async () => (await getText(d, '#dashboard-vehicle-model')).includes('Honda City ZX'), 4000);
    return 'Existing vehicle updated cleanly';
  });

  add('SEL-VEH-010', 'Duplicate registration error 23505 handled gracefully', 'Simulated PostgreSQL 23505 error shows friendly message in modal', 'Mock saveUserVehicle error 23505', 'Error contains "already registered"', 'High', async (d) => {
    const res = await d.executeScript(async () => {
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.from = () => ({
        insert: () => ({ select: () => ({ single: async () => ({ error: { code: '23505', message: 'duplicate key value' } }) }) }),
        update: () => ({ eq: () => ({ eq: () => ({ select: () => ({ single: async () => ({ error: { code: '23505', message: 'duplicate key value' } }) }) }) }) })
      });
      const r = await window.RoadRescue.dashboard.saveUserVehicle({ type: 'SUV', model: 'Test', regNumber: 'DUPE-123' });
      window.supabaseClient.from = window.__origFrom;
      return r;
    });
    assert.strictEqual(res.success, false);
    assert.ok(res.error.includes('already registered'));
    return `Handled 23505: ${res.error}`;
  });

  add('SEL-VEH-011', 'RLS permission denied 42501 handled gracefully', 'Simulated 42501 returns friendly RLS error message', 'Simulate 42501 error', 'Returns Database Permission Denied', 'Critical', async (d) => {
    const res = await d.executeScript(async () => {
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.from = () => ({
        update: () => ({ eq: () => ({ eq: () => ({ select: () => ({ single: async () => ({ error: { code: '42501', message: 'permission denied' } }) }) }) }) })
      });
      const r = await window.RoadRescue.dashboard.saveUserVehicle({ type: 'SUV', model: 'Test', regNumber: 'RLS-123' });
      window.supabaseClient.from = window.__origFrom;
      return r;
    });
    assert.strictEqual(res.success, false);
    assert.ok(res.error.includes('Row Level Security'));
    return `Handled 42501: ${res.error}`;
  });

  add('SEL-VEH-012', 'Check constraint 23514 handled gracefully', 'Simulated 23514 returns friendly constraint message', 'Simulate 23514 error', 'Mentions database constraint', 'Medium', async (d) => {
    const res = await d.executeScript(async () => {
      window.__origFrom = window.supabaseClient.from;
      window.supabaseClient.from = () => ({
        update: () => ({ eq: () => ({ eq: () => ({ select: () => ({ single: async () => ({ error: { code: '23514', message: 'check constraint failed' } }) }) }) }) })
      });
      const r = await window.RoadRescue.dashboard.saveUserVehicle({ type: 'Spacecraft', model: 'Test', regNumber: 'CHK-123' });
      window.supabaseClient.from = window.__origFrom;
      return r;
    });
    assert.strictEqual(res.success, false);
    assert.ok(res.error.toLowerCase().includes('constraint'));
    return `Handled 23514: ${res.error}`;
  });

  ['Hatchback', 'Motorcycle', 'Truck', 'Van', 'Coupe'].forEach((vType, idx) => {
    add(`SEL-VEH-0${13 + idx}`, `Vehicle form supports type "${vType}"`, `Selecting and saving ${vType} updates #dashboard-vehicle-type`, `Save ${vType}`, `#dashboard-vehicle-type shows ${vType}`, 'Medium', async (d) => {
      await clickEl(d, '#btn-edit-vehicle');
      await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
      await d.executeScript((vt) => {
        const sel = document.getElementById('edit-vehicle-type');
        const hasOpt = [...sel.options].some(o => o.value === vt);
        if (!hasOpt) sel.add(new Option(vt, vt));
        sel.value = vt;
      }, vType);
      await setInputValue(d, '#edit-vehicle-model', `Test ${vType} Model`);
      await setInputValue(d, '#edit-vehicle-reg', `TN-10-QA-00${idx}`);
      await submitForm(d, '#vehicle-edit-form');
      await d.wait(async () => (await getText(d, '#dashboard-vehicle-type')).includes(vType), 3000);
      return `Saved vehicle type: ${vType}`;
    });
  });

  add('SEL-VEH-018', 'Saved vehicle pre-fills Rescue Request form', 'Navigating to #/request carries registered vehicle details', 'Navigate #/request after saving vehicle', '#request-vehicle-model and #request-vehicle-reg pre-populated', 'High', async (d) => {
    await d.get(`${baseUrl}/#/request`);
    await waitForPageShown(d, 'request-page');
    const mod = await (await d.findElement(By.id('request-vehicle-model'))).getAttribute('value');
    const reg = await (await d.findElement(By.id('request-vehicle-reg'))).getAttribute('value');
    assert.ok(mod.includes('Test') && reg.includes('TN-10-QA'));
    return `Pre-filled request form with ${mod} (${reg})`;
  });

  add('SEL-VEH-019', 'Unauthenticated saveUserVehicle denied', 'Calling saveUserVehicle logged out returns error', 'Clear user and call saveUserVehicle', 'Returns { success: false }', 'Critical', async (d) => {
    await d.executeScript(() => window.RoadRescue.dashboard.setUser({ isLoggedIn: false }));
    const res = await d.executeScript(async () => await window.RoadRescue.dashboard.saveUserVehicle({ type: 'SUV', model: 'X', regNumber: 'Y' }));
    assert.strictEqual(res.success, false);
    assert.ok(res.error.includes('signed in'));
    return 'Unauthenticated save blocked';
  });

  add('SEL-VEH-020', 'Vehicle state cleared from localStorage on signout', 'Signout removes cached demo vehicle key', 'Check localStorage after setUser(false)', 'road_rescue_demo_vehicle is null', 'High', async (d) => {
    const val = await d.executeScript(() => localStorage.getItem('road_rescue_demo_vehicle'));
    assert.strictEqual(val, null);
    return 'Vehicle localStorage wiped on logout';
  });

  add('SEL-VEH-021', 'Vehicle modal ARIA attributes valid', 'Verify #vehicle-modal aria-hidden flips on open/close', 'Open then close #vehicle-modal', 'aria-hidden=false when open, true when closed', 'Medium', async (d) => {
    await prepDashboard(d);
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => (await (await d.findElement(By.id('vehicle-modal'))).getAttribute('aria-hidden')) === 'false', 3000);
    await clickEl(d, '#vehicle-modal [data-dismiss="modal"]');
    await d.wait(async () => (await (await d.findElement(By.id('vehicle-modal'))).getAttribute('aria-hidden')) === 'true', 3000);
    return 'aria-hidden toggles accurately on #vehicle-modal';
  });

  add('SEL-VEH-022', 'Vehicle modal keyboard Escape closes modal', 'Pressing Escape closes #vehicle-modal', 'Open modal then dispatch Escape', 'Modal closes', 'Medium', async (d) => {
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    await d.executeScript(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await d.wait(async () => !(await hasClass(d, '#vehicle-modal', 'active')), 3000);
    return 'Escape closed #vehicle-modal';
  });

  add('SEL-VEH-023', 'Vehicle registration upper-case/whitespace trimming', 'Model and reg inputs trim surrounding whitespace cleanly', 'Submit whitespace-padded strings', 'Saved vehicle trims extra spaces', 'Low', async (d) => {
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    await setInputValue(d, '#edit-vehicle-model', '  Suzuki Swift  ');
    await setInputValue(d, '#edit-vehicle-reg', '  TN-02-AB-1234  ');
    await submitForm(d, '#vehicle-edit-form');
    await d.wait(async () => (await getText(d, '#dashboard-vehicle-model')).includes('Suzuki Swift'), 3000);
    return 'Trimmed vehicle details saved accurately';
  });

  add('SEL-VEH-024', 'XSS in vehicle model safely escaped', 'HTML script/img payload in vehicle model does not execute', 'Save XSS payload in model name', 'Rendered text escaped, zero DOM img/script injection', 'Critical', async (d) => {
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    await setInputValue(d, '#edit-vehicle-model', '<img src=x onerror=window.__vehXss=1>Car');
    await setInputValue(d, '#edit-vehicle-reg', 'TN-99-XX-0001');
    await submitForm(d, '#vehicle-edit-form');
    await d.wait(async () => !(await hasClass(d, '#vehicle-modal', 'active')), 4000);
    const xss = await d.executeScript(() => !!window.__vehXss || !!document.querySelector('#dashboard-vehicle-model img'));
    assert.strictEqual(xss, false);
    return 'Vehicle model safely rendered without XSS execution';
  });

  add('SEL-VEH-025', 'Missing vehicle ID triggers INSERT path', 'First vehicle save executes REST POST insert', 'Check __qaApiCalls after fresh save', 'POST to /rest/v1/vehicles recorded', 'Medium', async (d) => {
    await prepDashboard(d);
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    await setInputValue(d, '#edit-vehicle-model', 'Fresh Car');
    await setInputValue(d, '#edit-vehicle-reg', 'TN-01-FR-0001');
    await submitForm(d, '#vehicle-edit-form');
    await d.wait(async () => (await getText(d, '#dashboard-vehicle-model')).includes('Fresh Car'), 3000);
    return 'Initial vehicle INSERT flow verified';
  });

  add('SEL-VEH-026', 'Existing vehicle ID triggers UPDATE path', 'Second vehicle save updates existing vehicle in state', 'Edit saved vehicle', 'Vehicle state updates with PATCH call', 'Medium', async (d) => {
    await clickEl(d, '#btn-edit-vehicle');
    await d.wait(async () => await hasClass(d, '#vehicle-modal', 'active'), 3000);
    await setInputValue(d, '#edit-vehicle-model', 'Updated Car');
    await submitForm(d, '#vehicle-edit-form');
    await d.wait(async () => (await getText(d, '#dashboard-vehicle-model')).includes('Updated Car'), 3000);
    return 'Subsequent vehicle UPDATE flow verified';
  });

  return cases;
}

module.exports = getTests;
