const { execFileSync } = require('child_process');
const { remote } = require('webdriverio');
const capsConfig = require('../config/capabilities');

async function checkAppiumEnvironment() {
  const diagnostics = {
    appiumReachable: false,
    adbAvailable: false,
    connectedDevices: [],
    blockerReason: null
  };

  // 1. Check ADB devices
  try {
    const out = execFileSync(capsConfig.adbPath, ['devices'], { encoding: 'utf8', timeout: 4000 });
    diagnostics.adbAvailable = true;
    const lines = out.split(/\r?\n/).slice(1).map(l => l.trim()).filter(l => l && !l.startsWith('*'));
    diagnostics.connectedDevices = lines.filter(l => /\tdevice$/.test(l)).map(l => l.split('\t')[0]);
  } catch (err) {
    diagnostics.adbAvailable = false;
  }

  // 2. Check Appium server status endpoint
  try {
    const res = await fetch(`http://${capsConfig.appiumHost}:${capsConfig.appiumPort}/status`, {
      signal: AbortSignal.timeout(2500)
    });
    if (res.ok) {
      diagnostics.appiumReachable = true;
    }
  } catch (_) {
    diagnostics.appiumReachable = false;
  }

  if (!diagnostics.appiumReachable || diagnostics.connectedDevices.length === 0) {
    const reasons = [];
    if (!diagnostics.appiumReachable) {
      reasons.push(`Appium Server not running on http://${capsConfig.appiumHost}:${capsConfig.appiumPort}`);
    }
    if (!diagnostics.adbAvailable || diagnostics.connectedDevices.length === 0) {
      reasons.push('No Android Emulator or physical Android device attached via ADB');
    }
    diagnostics.blockerReason = `${reasons.join('; ')}. Execute via GitHub Actions Android Emulator workflow (.github/workflows/appium-tests.yml) or attach an Android Emulator + start Appium locally.`;
  }

  return diagnostics;
}

async function createMobileSession(useInstalledPwa = false) {
  const capabilities = useInstalledPwa
    ? capsConfig.installedPwaCapabilities
    : capsConfig.androidBrowserCapabilities;

  return await remote({
    hostname: capsConfig.appiumHost,
    port: capsConfig.appiumPort,
    path: capsConfig.appiumPath,
    logLevel: 'warn',
    capabilities
  });
}

async function tapElement(client, selector) {
  const el = await client.$(selector);
  await el.waitForDisplayed({ timeout: 8000 });
  await el.click();
  return el;
}

async function scrollIntoView(client, selector) {
  await client.execute((sel) => {
    const el = document.querySelector(sel);
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
  }, selector);
}

module.exports = {
  checkAppiumEnvironment,
  createMobileSession,
  tapElement,
  scrollIntoView
};
