const path = require('path');

const appPort = parseInt(process.env.TEST_PORT || '8096', 10);

module.exports = {
  appiumHost: process.env.APPIUM_HOST || '127.0.0.1',
  appiumPort: parseInt(process.env.APPIUM_PORT || '4723', 10),
  appiumPath: process.env.APPIUM_PATH || '/',
  appPort,
  get baseUrl() {
    // Inside Android emulator, 10.0.2.2 maps to host machine localhost
    return process.env.APPIUM_BASE_URL || `http://10.0.2.2:${appPort}`;
  },
  adbPath: process.env.ADB_PATH || (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe') : 'adb'),
  reportsDir: path.resolve(__dirname, '..', 'reports'),
  reportXlsxPath: path.resolve(__dirname, '..', 'reports', 'appium-test-report.xlsx'),
  reportJsonPath: path.resolve(__dirname, '..', 'reports', 'appium-results.json'),
  androidBrowserCapabilities: {
    platformName: 'Android',
    webSocketUrl: false,
    'wdio:enforceWebDriverClassic': true,
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': process.env.ANDROID_DEVICE_NAME || 'Android Emulator',
    'appium:platformVersion': process.env.ANDROID_PLATFORM_VERSION || '14',
    browserName: 'Chrome',
    'appium:chromedriverAutodownload': true,
    'goog:chromeOptions': {
      args: [
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-notifications'
      ]
    }
  },
  installedPwaCapabilities: {
    platformName: 'Android',
    webSocketUrl: false,
    'wdio:enforceWebDriverClassic': true,
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': process.env.ANDROID_DEVICE_NAME || 'Android Emulator',
    'appium:platformVersion': process.env.ANDROID_PLATFORM_VERSION || '14',
    'appium:appPackage': process.env.PWA_WEBAPK_PACKAGE || 'com.android.chrome',
    'appium:appActivity': process.env.PWA_WEBAPK_ACTIVITY || 'com.google.android.apps.chrome.Main',
    'appium:noReset': true
  },
  screenProfiles: [
    { name: 'Compact Android (360x740)', width: 360, height: 740 },
    { name: 'Standard Android (390x844)', width: 390, height: 844 },
    { name: 'Pixel / Large Android (412x915)', width: 412, height: 915 },
    { name: 'Landscape Android (740x360)', width: 740, height: 360 }
  ]
};
