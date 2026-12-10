const fs = require('fs');
const path = require('path');
const config = require('./config');
const { startServer, stopServer } = require('./helpers/server');
const { createDriver, installIsolatedFetchMock } = require('./helpers/driver');
const SeleniumTestRunner = require('./helpers/test-runner');
const { generateE2EExcelReport } = require('./helpers/excel-reporter');

const modules = [
  require('./tests/login-tests'),
  require('./tests/registration-tests'),
  require('./tests/driver-dashboard-tests'),
  require('./tests/vehicle-tests'),
  require('./tests/rescue-request-tests'),
  require('./tests/nearby-services-tests'),
  require('./tests/provider-tests'),
  require('./tests/admin-tests'),
  require('./tests/navigation-tests'),
  require('./tests/responsive-tests'),
  require('./tests/pwa-tests')
];

async function main() {
  const runner = new SeleniumTestRunner();
  let baseUrl = config.baseUrl;
  let driver = null;

  console.log('====================================================================');
  console.log(' ROAD RESCUE SYSTEM — SELENIUM WEB FRONTEND E2E SUITE');
  console.log('====================================================================');

  try {
    baseUrl = await startServer();
    console.log(`[Selenium] App Server ready at: ${baseUrl}`);

    driver = await createDriver();
    await driver.get(`${baseUrl}/#/portal-select`);
    await installIsolatedFetchMock(driver);

    const allCases = modules.flatMap((modFn) => modFn(baseUrl));
    console.log(`[Selenium] Discovered ${allCases.length} automated test cases across ${modules.length} modules.\n`);

    let currentMod = '';
    for (const tc of allCases) {
      if (tc.module !== currentMod) {
        currentMod = tc.module;
        console.log(`\n▶ Running Module: ${currentMod}`);
      }
      await runner.runCase(driver, tc);
      const last = runner.results[runner.results.length - 1];
      const badge = last.status === 'Passed' ? '✓' : (last.status === 'Failed' ? '✗' : '⊘');
      if (last.status === 'Failed') {
        console.error(`  ${badge} [${last.testCaseId}] ${last.testScenario} -> FAILED: ${last.failureReason}`);
      }
    }

    const summary = runner.getSummary();
    fs.mkdirSync(config.reportsDir, { recursive: true });
    fs.writeFileSync(config.reportJsonPath, JSON.stringify({ summary, results: runner.results }, null, 2), 'utf8');

    await generateE2EExcelReport({
      results: runner.results,
      summary,
      outputPath: config.reportXlsxPath,
      suiteTitle: 'Road Rescue System — Selenium Web Frontend E2E Test Report',
      environmentInfo: {
        baseUrl,
        engine: 'Google Chrome (Headless) + Selenium WebDriver 4 + Selenium Manager'
      }
    });

    console.log('\n====================================================================');
    console.log(` SELENIUM RESULTS: ${summary.passed}/${summary.total} Passed | Failed: ${summary.failed} | Skipped: ${summary.skipped} | Blocked: ${summary.blocked} | Pass Rate: ${summary.passRate}%`);
    console.log(` Duration: ${(summary.totalTimeMs / 1000).toFixed(2)}s`);
    console.log(` Excel Report: ${config.reportXlsxPath}`);
    console.log('====================================================================\n');

    process.exitCode = summary.failed > 0 ? 1 : 0;
  } catch (err) {
    console.error('[Selenium Fatal Error]:', err);
    process.exitCode = 1;
  } finally {
    if (driver) {
      try { await driver.quit(); } catch (_) {}
    }
    await stopServer();
  }
}

main();
