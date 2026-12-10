class AppiumTestRunner {
  constructor() {
    this.results = [];
  }

  recordBlocked(tc, reason) {
    this.results.push({
      testCaseId: tc.id,
      module: tc.module,
      testScenario: tc.scenario,
      testDescription: tc.description,
      preconditions: tc.preconditions,
      testSteps: tc.steps,
      testData: `${tc.executionMode || 'Mobile Browser (Chrome)'} | ${tc.testData || 'N/A'}`,
      expectedResult: tc.expectedResult,
      actualResult: `BLOCKED: ${reason}`,
      status: 'Blocked',
      priority: tc.priority || 'Medium',
      executionTimeMs: 0,
      failureReason: reason,
      evidenceRef: 'Environment check: ADB / Appium status probe',
      executionTimestamp: new Date().toISOString()
    });
  }

  async runCase(client, tc) {
    const start = Date.now();
    const ts = new Date().toISOString();

    if (tc.blockedReason) {
      this.recordBlocked(tc, tc.blockedReason);
      return;
    }

    if (tc.skipReason) {
      this.results.push({
        testCaseId: tc.id,
        module: tc.module,
        testScenario: tc.scenario,
        testDescription: tc.description,
        preconditions: tc.preconditions,
        testSteps: tc.steps,
        testData: `${tc.executionMode || 'Mobile Browser (Chrome)'} | ${tc.testData || 'N/A'}`,
        expectedResult: tc.expectedResult,
        actualResult: tc.skipReason,
        status: 'Skipped',
        priority: tc.priority || 'Medium',
        executionTimeMs: 0,
        failureReason: tc.skipReason,
        evidenceRef: 'Skipped per execution capability policy',
        executionTimestamp: ts
      });
      return;
    }

    let status = 'Passed';
    let actualResult = tc.expectedResult;
    let failureReason = '';
    let evidenceRef = tc.executionMode || 'Appium UiAutomator2 + Chrome';

    try {
      const out = await tc.fn(client);
      if (typeof out === 'string' && out.length > 0) actualResult = out;
    } catch (err) {
      status = 'Failed';
      failureReason = err && err.message ? err.message.slice(0, 400) : String(err);
      actualResult = `Appium failure: ${failureReason}`;
    }

    this.results.push({
      testCaseId: tc.id,
      module: tc.module,
      testScenario: tc.scenario,
      testDescription: tc.description,
      preconditions: tc.preconditions,
      testSteps: tc.steps,
      testData: `${tc.executionMode || 'Mobile Browser (Chrome)'} | ${tc.testData || 'N/A'}`,
      expectedResult: tc.expectedResult,
      actualResult,
      status,
      priority: tc.priority || 'Medium',
      executionTimeMs: Date.now() - start,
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
    const totalTimeMs = this.results.reduce((a, r) => a + (r.executionTimeMs || 0), 0);
    return { total, executed, passed, failed, skipped, blocked, passRate, totalTimeMs };
  }
}

module.exports = AppiumTestRunner;
