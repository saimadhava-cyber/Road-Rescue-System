const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const DETAILED_COLUMNS = [
  { header: 'Test Case ID', key: 'testCaseId', width: 16 },
  { header: 'Module', key: 'module', width: 20 },
  { header: 'Test Scenario', key: 'testScenario', width: 28 },
  { header: 'Test Description', key: 'testDescription', width: 38 },
  { header: 'Preconditions', key: 'preconditions', width: 28 },
  { header: 'Test Steps', key: 'testSteps', width: 38 },
  { header: 'Test Data', key: 'testData', width: 26 },
  { header: 'Expected Result', key: 'expectedResult', width: 34 },
  { header: 'Actual Result', key: 'actualResult', width: 36 },
  { header: 'Status', key: 'status', width: 12 },
  { header: 'Priority', key: 'priority', width: 12 },
  { header: 'Execution Time', key: 'executionTime', width: 15 },
  { header: 'Failure Reason', key: 'failureReason', width: 34 },
  { header: 'Evidence Reference', key: 'evidenceRef', width: 30 },
  { header: 'Execution Timestamp', key: 'executionTimestamp', width: 24 }
];

function styleHeaderRow(row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: 'FFF59E0B' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } }
    };
  });
}

function styleStatusCell(cell, status) {
  const colors = {
    Passed: { bg: 'FFDCFCE7', fg: 'FF166534' },
    Failed: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
    Skipped: { bg: 'FFFEF3C7', fg: 'FF92400E' },
    Blocked: { bg: 'FFE2E8F0', fg: 'FF334155' }
  };
  const c = colors[status] || colors.Blocked;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.bg } };
  cell.font = { bold: true, color: { argb: c.fg } };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
}

function formatRowBorders(row) {
  row.eachCell((cell) => {
    cell.alignment = cell.alignment || { vertical: 'top', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
    };
  });
}

async function generateE2EExcelReport({
  results,
  summary,
  outputPath,
  suiteTitle = 'Selenium Web Frontend E2E Test Report',
  environmentInfo = {}
}) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Road Rescue Automated QA Pipeline';
  wb.created = new Date();

  // 1. Executive Summary
  const execSheet = wb.addWorksheet('Executive Summary');
  execSheet.columns = [
    { header: 'Metric / Attribute', key: 'metric', width: 34 },
    { header: 'Value', key: 'value', width: 52 }
  ];
  styleHeaderRow(execSheet.getRow(1));
  execSheet.views = [{ state: 'frozen', ySplit: 1 }];

  const execRows = [
    { metric: 'Test Suite', value: suiteTitle },
    { metric: 'Target URL', value: environmentInfo.baseUrl || 'http://127.0.0.1:8095' },
    { metric: 'Browser / Engine', value: environmentInfo.engine || 'Google Chrome (Headless via Selenium Manager)' },
    { metric: 'Execution Date (UTC)', value: new Date().toISOString() },
    { metric: 'Total Test Cases Discovered', value: summary.total },
    { metric: 'Total Executed (Passed + Failed)', value: summary.executed },
    { metric: 'Passed', value: summary.passed },
    { metric: 'Failed', value: summary.failed },
    { metric: 'Skipped', value: summary.skipped },
    { metric: 'Blocked', value: summary.blocked },
    { metric: 'Pass Percentage (of Executed)', value: `${summary.passRate}%` },
    { metric: 'Total Execution Duration', value: `${(summary.totalTimeMs / 1000).toFixed(2)} seconds` },
    { metric: 'Overall Gate Status', value: summary.failed === 0 && summary.executed > 0 ? 'PASSED' : (summary.executed === 0 ? 'BLOCKED / NOT EXECUTED' : 'FAILED') }
  ];
  execRows.forEach(r => {
    const row = execSheet.addRow(r);
    formatRowBorders(row);
  });

  // 2. Detailed Test Results
  const detailSheet = wb.addWorksheet('Detailed Test Results');
  detailSheet.columns = DETAILED_COLUMNS;
  styleHeaderRow(detailSheet.getRow(1));
  detailSheet.views = [{ state: 'frozen', ySplit: 1 }];
  detailSheet.autoFilter = { from: 'A1', to: 'O1' };

  results.forEach((r) => {
    const row = detailSheet.addRow({
      ...r,
      executionTime: `${r.executionTimeMs || 0} ms`
    });
    formatRowBorders(row);
    styleStatusCell(row.getCell('status'), r.status);
  });

  // 3. Module-wise Summary
  const modSheet = wb.addWorksheet('Module-wise Summary');
  modSheet.columns = [
    { header: 'Module', key: 'module', width: 24 },
    { header: 'Total Cases', key: 'total', width: 14 },
    { header: 'Executed', key: 'executed', width: 14 },
    { header: 'Passed', key: 'passed', width: 12 },
    { header: 'Failed', key: 'failed', width: 12 },
    { header: 'Skipped', key: 'skipped', width: 12 },
    { header: 'Blocked', key: 'blocked', width: 12 },
    { header: 'Pass Rate (%)', key: 'passRate', width: 15 },
    { header: 'Total Duration (s)', key: 'durationSec', width: 18 }
  ];
  styleHeaderRow(modSheet.getRow(1));
  modSheet.views = [{ state: 'frozen', ySplit: 1 }];
  modSheet.autoFilter = { from: 'A1', to: 'I1' };

  const modulesMap = new Map();
  results.forEach((r) => {
    if (!modulesMap.has(r.module)) {
      modulesMap.set(r.module, { module: r.module, total: 0, executed: 0, passed: 0, failed: 0, skipped: 0, blocked: 0, timeMs: 0 });
    }
    const m = modulesMap.get(r.module);
    m.total++;
    if (r.status === 'Passed') { m.passed++; m.executed++; }
    else if (r.status === 'Failed') { m.failed++; m.executed++; }
    else if (r.status === 'Skipped') m.skipped++;
    else if (r.status === 'Blocked') m.blocked++;
    m.timeMs += (r.executionTimeMs || 0);
  });

  for (const m of modulesMap.values()) {
    const rate = m.executed > 0 ? Number(((m.passed / m.executed) * 100).toFixed(2)) : 0;
    const row = modSheet.addRow({
      module: m.module,
      total: m.total,
      executed: m.executed,
      passed: m.passed,
      failed: m.failed,
      skipped: m.skipped,
      blocked: m.blocked,
      passRate: `${rate}%`,
      durationSec: Number((m.timeMs / 1000).toFixed(2))
    });
    formatRowBorders(row);
  }

  // 4. Failed Tests
  const failSheet = wb.addWorksheet('Failed Tests');
  failSheet.columns = DETAILED_COLUMNS;
  styleHeaderRow(failSheet.getRow(1));
  failSheet.views = [{ state: 'frozen', ySplit: 1 }];
  const failedList = results.filter(r => r.status === 'Failed');
  if (failedList.length === 0) {
    const row = failSheet.addRow({ testCaseId: 'NONE', module: '-', testScenario: 'No failed tests recorded', status: 'Passed' });
    formatRowBorders(row);
  } else {
    failedList.forEach((r) => {
      const row = failSheet.addRow({ ...r, executionTime: `${r.executionTimeMs || 0} ms` });
      formatRowBorders(row);
      styleStatusCell(row.getCell('status'), r.status);
    });
  }

  // 5. Skipped and Blocked Tests
  const skipSheet = wb.addWorksheet('Skipped and Blocked Tests');
  skipSheet.columns = DETAILED_COLUMNS;
  styleHeaderRow(skipSheet.getRow(1));
  skipSheet.views = [{ state: 'frozen', ySplit: 1 }];
  const sbList = results.filter(r => r.status === 'Skipped' || r.status === 'Blocked');
  if (sbList.length === 0) {
    const row = skipSheet.addRow({ testCaseId: 'NONE', module: '-', testScenario: 'No skipped or blocked tests recorded', status: 'Passed' });
    formatRowBorders(row);
  } else {
    sbList.forEach((r) => {
      const row = skipSheet.addRow({ ...r, executionTime: `${r.executionTimeMs || 0} ms` });
      formatRowBorders(row);
      styleStatusCell(row.getCell('status'), r.status);
    });
  }

  // 6. Execution Metrics
  const metSheet = wb.addWorksheet('Execution Metrics');
  metSheet.columns = [
    { header: 'Metric', key: 'metric', width: 34 },
    { header: 'Measurement', key: 'measurement', width: 28 }
  ];
  styleHeaderRow(metSheet.getRow(1));
  metSheet.views = [{ state: 'frozen', ySplit: 1 }];

  const durations = results.filter(r => r.status === 'Passed' || r.status === 'Failed').map(r => r.executionTimeMs || 0).sort((a, b) => a - b);
  const avgMs = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0;
  const minMs = durations.length ? durations[0] : 0;
  const maxMs = durations.length ? durations[durations.length - 1] : 0;
  const p95Ms = durations.length ? durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.95))] : 0;

  [
    { metric: 'Total Test Cases', measurement: summary.total },
    { metric: 'Total Executed', measurement: summary.executed },
    { metric: 'Average Case Duration (ms)', measurement: avgMs },
    { metric: 'Minimum Case Duration (ms)', measurement: minMs },
    { metric: 'Maximum Case Duration (ms)', measurement: maxMs },
    { metric: 'P95 Case Duration (ms)', measurement: p95Ms },
    { metric: 'Total Suite Wall-Clock (s)', measurement: Number((summary.totalTimeMs / 1000).toFixed(2)) }
  ].forEach(r => {
    const row = metSheet.addRow(r);
    formatRowBorders(row);
  });

  await wb.xlsx.writeFile(outputPath);
  return outputPath;
}

module.exports = { generateE2EExcelReport, DETAILED_COLUMNS };
