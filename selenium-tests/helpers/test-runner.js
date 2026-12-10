const { captureFailureScreenshot } = require('./driver');

class SeleniumTestRunner {
  constructor() {
    this.results = [];
  }

  async runCase(driver, tc) {
    const start = Date.now();
    const ts = new Date().toISOString();
    let status = 'Passed';
    let actualResult = tc.expectedResult;
    let failureReason = '';
    let evidenceRef = tc.evidenceRef || 'DOM + WebDriver assertion';

    if (tc.skipReason) {
      status = 'Skipped';
      actualResult = tc.skipReason;
      failureReason = tc.skipReason;
      this.results.push({
        testCaseId: tc.id,
        module: tc.module,
        testScenario: tc.scenario,
        testDescription: tc.description,
        preconditions: tc.preconditions,
        testSteps: tc.steps,
        testData: tc.testData || 'N/A',
        expectedResult: tc.expectedResult,
        actualResult,
        status,
        priority: tc.priority || 'Medium',
        executionTimeMs: 0,
        failureReason,
        evidenceRef,
        executionTimestamp: ts
      });
      return;
    }

    if (tc.blockedReason) {
      status = 'Blocked';
      actualResult = tc.blockedReason;
      failureReason = tc.blockedReason;
      this.results.push({
        testCaseId: tc.id,
        module: tc.module,
        testScenario: tc.scenario,
        testDescription: tc.description,
        preconditions: tc.preconditions,
        testSteps: tc.steps,
        testData: tc.testData || 'N/A',
        expectedResult: tc.expectedResult,
        actualResult,
        status,
        priority: tc.priority || 'Medium',
        executionTimeMs: 0,
        failureReason,
        evidenceRef,
        executionTimestamp: ts
      });
      return;
    }

    try {
      const outcome = await tc.fn(driver);
      if (typeof outcome === 'string' && outcome.length > 0) {
        actualResult = outcome;
      }
    } catch (err) {
      status = 'Failed';
      failureReason = err && err.message ? err.message.slice(0, 400) : String(err);
      actualResult = `Assertion/Execution error: ${failureReason}`;
      if (driver) {
        const shot = await captureFailureScreenshot(driver, tc.id);
        if (shot) evidenceRef = shot;
      }
    }

    const elapsed = Date.now() - start;
    this.results.push({
      testCaseId: tc.id,
      module: tc.module,
      testScenario: tc.scenario,
      testDescription: tc.description,
      preconditions: tc.preconditions,
      testSteps: tc.steps,
      testData: tc.testData || 'N/A (no credentials exposed)',
      expectedResult: tc.expectedResult,
      actualResult,
      status,
      priority: tc.priority || 'Medium',
      executionTimeMs: elapsed,
      failureReason,
      evidenceRef,
      executionTimestamp: ts
    });
  }

  getSummary() {
    const total = this.results.length;
    const passed = this.results.filter(r => r.status === 'Passed').length;
    const failed = this.results.filter(r => r.status === 'Failed').length;
    const skipped = this.results.filter(r => r.status === 'Skipped').length;
    const blocked = this.results.filter(r => r.status === 'Blocked').length;
    const executed = passed + failed;
    const passRate = executed > 0 ? Number(((passed / executed) * 100).toFixed(2)) : 0;
    const totalTimeMs = this.results.reduce((acc, r) => acc + (r.executionTimeMs || 0), 0);

    return { total, executed, passed, failed, skipped, blocked, passRate, totalTimeMs };
  }
}

module.exports = SeleniumTestRunner;
