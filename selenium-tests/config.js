const path = require('path');

module.exports = {
  port: parseInt(process.env.TEST_PORT || '8095', 10),
  get baseUrl() {
    return process.env.BASE_URL || `http://127.0.0.1:${this.port}`;
  },
  headless: process.env.HEADLESS !== 'false',
  implicitWaitMs: 0,
  explicitWaitMs: 8000,
  pageLoadTimeoutMs: 25000,
  reportsDir: path.resolve(__dirname, 'reports'),
  screenshotsDir: path.resolve(__dirname, 'reports', 'screenshots'),
  reportXlsxPath: path.resolve(__dirname, 'reports', 'selenium-test-report.xlsx'),
  reportJsonPath: path.resolve(__dirname, 'reports', 'selenium-results.json'),
  syntheticAccounts: {
    driver: {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'QA Test Driver',
      email: 'qa-driver@example.test',
      phone: '+919876543210',
      role: 'driver',
      roleDisplay: 'Driver Member',
      isLoggedIn: true
    },
    provider: {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'QA Rapid Towing Station',
      email: 'qa-provider@example.test',
      phone: '+919876500001',
      role: 'provider',
      roleDisplay: 'Service Provider',
      providerId: '33333333-3333-4333-8333-333333333333',
      isLoggedIn: true
    },
    admin: {
      id: '44444444-4444-4444-8444-444444444444',
      name: 'QA System Admin',
      email: 'qa-admin@example.test',
      phone: '+919876500002',
      role: 'admin',
      roleDisplay: 'Administrator',
      isLoggedIn: true
    }
  }
};
