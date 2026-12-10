const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'Test Reports');
const MASTER_XLSX = path.join(OUT_DIR, 'master-test-summary.xlsx');

function readJsonSafe(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (_) {
    return null;
  }
}

function styleHeader(row, accentHex = 'FFF59E0B') {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: accentHex } }
    };
  });
}

function styleDataRow(row) {
  row.eachCell((cell) => {
    cell.alignment = { vertical: 'top', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
    };
  });
}

function styleStatusCell(cell, status) {
  const map = {
    Passed: { bg: 'FFDCFCE7', fg: 'FF166534' },
    PASS: { bg: 'FFDCFCE7', fg: 'FF166534' },
    Failed: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
    FAIL: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
    Blocked: { bg: 'FFFEF3C7', fg: 'FF92400E' },
    Skipped: { bg: 'FFF1F5F9', fg: 'FF475569' }
  };
  const s = map[status];
  if (s) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: s.bg } };
    cell.font = { bold: true, color: { argb: s.fg } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }
}

function styleSeverityCell(cell, sev) {
  const map = {
    Critical: { bg: 'FF991B1B', fg: 'FFFFFFFF' },
    High: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
    Medium: { bg: 'FFFEF3C7', fg: 'FF92400E' },
    Low: { bg: 'FFE0F2FE', fg: 'FF075985' },
    Info: { bg: 'FFF1F5F9', fg: 'FF334155' }
  };
  const s = map[sev];
  if (s) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: s.bg } };
    cell.font = { bold: true, color: { argb: s.fg } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }
}

function addTestRowsSheet(wb, title, results) {
  const ws = wb.addWorksheet(title);
  ws.columns = [
    { header: 'Test Case ID', key: 'testCaseId', width: 14 },
    { header: 'Module', key: 'module', width: 24 },
    { header: 'Test Scenario', key: 'testScenario', width: 32 },
    { header: 'Test Description', key: 'testDescription', width: 42 },
    { header: 'Preconditions', key: 'preconditions', width: 30 },
    { header: 'Test Steps', key: 'testSteps', width: 34 },
    { header: 'Test Data', key: 'testData', width: 24 },
    { header: 'Expected Result', key: 'expectedResult', width: 30 },
    { header: 'Actual Result', key: 'actualResult', width: 32 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Priority', key: 'priority', width: 12 },
    { header: 'Execution Time', key: 'execTime', width: 15 },
    { header: 'Failure Reason', key: 'failureReason', width: 32 },
    { header: 'Evidence Reference', key: 'evidenceRef', width: 28 },
    { header: 'Execution Timestamp', key: 'executionTimestamp', width: 24 }
  ];
  styleHeader(ws.getRow(1));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: 'A1', to: 'O1' };

  (results || []).forEach((r) => {
    const row = ws.addRow({
      testCaseId: r.testCaseId,
      module: r.module,
      testScenario: r.testScenario,
      testDescription: r.testDescription,
      preconditions: r.preconditions,
      testSteps: r.testSteps,
      testData: r.testData,
      expectedResult: r.expectedResult,
      actualResult: r.actualResult,
      status: r.status,
      priority: r.priority,
      execTime: `${r.executionTimeMs || 0} ms`,
      failureReason: r.failureReason || '',
      evidenceRef: r.evidenceRef || '',
      executionTimestamp: r.executionTimestamp || ''
    });
    styleDataRow(row);
    styleStatusCell(row.getCell('status'), r.status);
  });
}

async function generateMasterReport() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const sel = readJsonSafe('selenium-tests/reports/selenium-results.json') || {
    summary: { total: 0, executed: 0, passed: 0, failed: 0, skipped: 0, blocked: 0, passRate: 0 },
    modules: {},
    results: []
  };
  const app = readJsonSafe('appium-tests/reports/appium-results.json') || {
    environment: { mode: 'Not Executed' },
    summary: { total: 0, executed: 0, passed: 0, failed: 0, skipped: 0, blocked: 0, passRate: 0 },
    results: []
  };
  const sec = readJsonSafe('security-tests/reports/security-summary.json') || {
    securityScore: 0,
    sevCounts: { Critical: 0, High: 0, Medium: 0, Low: 0, Info: 0 },
    totalFindings: 0,
    totalEndpoints: 0,
    gitleaks: { available: false, count: 0 },
    npmAudit: { critical: 0, high: 0, moderate: 0, low: 0, total: 0 },
    findings: [],
    endpoints: []
  };
  const perf = readJsonSafe('performance-tests/reports/performance-results.json') || {
    k6Version: 'Not Executed',
    smoke: { totalRequests: 0, rps: 0, avgMs: 0, p95Ms: 0, p99Ms: 0, errorRatePct: 0, thresholds: [] },
    baseline: { vusMax: 100, durationSec: 60, totalRequests: 0, successfulRequests: 0, failedRequests: 0, rps: 0, avgMs: 0, minMs: 0, medMs: 0, p90Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0, errorRatePct: 0, throughputKBps: 0, statusDistribution: { http_2xx: 0, http_4xx: 0, http_5xx: 0 }, thresholds: [] }
  };

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Road Rescue Master QA Suite';
  wb.created = new Date();

  const selSum = sel.summary || {};
  const appSum = app.summary || {};
  const selExecuted = Math.max(0, (selSum.total || 0) - (selSum.skipped || 0) - (selSum.blocked || 0));
  const appExecuted = appSum.executed != null ? appSum.executed : Math.max(0, (appSum.total || 0) - (appSum.skipped || 0) - (appSum.blocked || 0));

  // ── 1. Overall Test Summary ──────────────────────────────────────
  const s1 = wb.addWorksheet('Overall Test Summary');
  s1.columns = [
    { header: 'QA Domain / Metric', key: 'domain', width: 32 },
    { header: 'Discovered', key: 'discovered', width: 14 },
    { header: 'Executed', key: 'executed', width: 14 },
    { header: 'Passed', key: 'passed', width: 14 },
    { header: 'Failed', key: 'failed', width: 14 },
    { header: 'Skipped', key: 'skipped', width: 14 },
    { header: 'Blocked', key: 'blocked', width: 14 },
    { header: 'Pass %', key: 'passRate', width: 14 },
    { header: 'Visual / Status Notes', key: 'notes', width: 46 }
  ];
  styleHeader(s1.getRow(1));
  s1.views = [{ state: 'frozen', ySplit: 1 }];

  const selBar = '█'.repeat(Math.round((selSum.passRate || 0) / 10)) + '░'.repeat(10 - Math.round((selSum.passRate || 0) / 10));
  const appBar = '█'.repeat(Math.round((appSum.passRate || 0) / 10)) + '░'.repeat(10 - Math.round((appSum.passRate || 0) / 10));

  const rSel = s1.addRow({
    domain: 'Selenium Web E2E (Headless Chrome)',
    discovered: selSum.total || 0,
    executed: selExecuted,
    passed: selSum.passed || 0,
    failed: selSum.failed || 0,
    skipped: selSum.skipped || 0,
    blocked: selSum.blocked || 0,
    passRate: `${selSum.passRate || 0}%`,
    notes: `[${selBar}] Isolated browser E2E suite`
  });
  styleDataRow(rSel);

  const rApp = s1.addRow({
    domain: 'Appium Mobile E2E (Android + PWA)',
    discovered: appSum.total || 0,
    executed: appExecuted,
    passed: appSum.passed || 0,
    failed: appSum.failed || 0,
    skipped: appSum.skipped || 0,
    blocked: appSum.blocked || 0,
    passRate: `${appSum.passRate || 0}%`,
    notes: `[${appBar}] ${app.environment?.mode || 'Blocked without Android emulator/device'}`
  });
  styleDataRow(rApp);

  const totalDiscovered = (selSum.total || 0) + (appSum.total || 0);
  const totalExecuted = selExecuted + appExecuted;
  const totalPassed = (selSum.passed || 0) + (appSum.passed || 0);
  const overallRate = totalExecuted > 0 ? Number(((totalPassed / totalExecuted) * 100).toFixed(2)) : 0;

  const rTot = s1.addRow({
    domain: 'TOTAL E2E AUTOMATION SUITE',
    discovered: { formula: 'SUM(B2:B3)', result: totalDiscovered },
    executed: { formula: 'SUM(C2:C3)', result: totalExecuted },
    passed: { formula: 'SUM(D2:D3)', result: totalPassed },
    failed: { formula: 'SUM(E2:E3)', result: (selSum.failed || 0) + (appSum.failed || 0) },
    skipped: { formula: 'SUM(F2:F3)', result: (selSum.skipped || 0) + (appSum.skipped || 0) },
    blocked: { formula: 'SUM(G2:G3)', result: (selSum.blocked || 0) + (appSum.blocked || 0) },
    passRate: `${overallRate}%`,
    notes: `Active executed pass rate: ${overallRate}% (${appSum.blocked || 0} blocked awaiting Android emulator)`
  });
  rTot.font = { bold: true };
  styleDataRow(rTot);

  s1.addRow({});
  const secHdr = s1.addRow({ domain: 'SECURITY & PERFORMANCE HIGHLIGHTS', discovered: 'Metric / Count', executed: 'Value / Status', notes: 'Details' });
  styleHeader(secHdr, 'FF38BDF8');

  [
    ['Security Overall Score', 'Out of 100', `${sec.securityScore} / 100`, `Critical: ${sec.sevCounts.Critical} | High: ${sec.sevCounts.High} | Medium: ${sec.sevCounts.Medium} | Low: ${sec.sevCounts.Low}`],
    ['Critical Findings', 'Gate Metric', sec.sevCounts.Critical, sec.sevCounts.Critical === 0 ? 'PASS (Zero Critical findings)' : 'FAIL (Critical findings present)'],
    ['High / Medium / Low Findings', 'Breakdown', `${sec.sevCounts.High} / ${sec.sevCounts.Medium} / ${sec.sevCounts.Low}`, 'Includes SEC-001 toast.js XSS discovered during Selenium'],
    ['Gitleaks Secret Scan', 'Private Secrets', sec.gitleaks?.count || 0, sec.gitleaks?.available ? 'Verified locally via gitleaks.exe' : 'Scanner unavailable'],
    ['k6 Smoke Test (5 VU / 10s)', 'Requests / RPS', `${perf.smoke?.totalRequests || 0} req`, `${perf.smoke?.rps || 0} RPS | Avg ${perf.smoke?.avgMs || 0}ms | Err ${perf.smoke?.errorRatePct || 0}%`],
    ['k6 Baseline Load (100 VU / 60s)', 'Requests / RPS', `${perf.baseline?.totalRequests || 0} req`, `${perf.baseline?.rps || 0} RPS | Avg ${perf.baseline?.avgMs || 0}ms | P95 ${perf.baseline?.p95Ms || 0}ms | P99 ${perf.baseline?.p99Ms || 0}ms | Err ${perf.baseline?.errorRatePct || 0}%`]
  ].forEach(([d, m, v, n]) => {
    const r = s1.addRow({ domain: d, discovered: m, executed: v, notes: n });
    styleDataRow(r);
  });

  // ── 2. Selenium Results ──────────────────────────────────────────
  addTestRowsSheet(wb, 'Selenium Results', sel.results || []);

  // ── 3. Appium Results ────────────────────────────────────────────
  addTestRowsSheet(wb, 'Appium Results', app.results || []);

  // ── 4. Security Findings ─────────────────────────────────────────
  const s4 = wb.addWorksheet('Security Findings');
  s4.columns = [
    { header: 'Finding ID', key: 'id', width: 12 },
    { header: 'Severity', key: 'severity', width: 12 },
    { header: 'Vulnerability Type', key: 'type', width: 32 },
    { header: 'CWE / CVE', key: 'cwe', width: 16 },
    { header: 'File Path', key: 'filePath', width: 28 },
    { header: 'Endpoint', key: 'endpoint', width: 30 },
    { header: 'Description', key: 'description', width: 46 },
    { header: 'Evidence', key: 'evidence', width: 40 },
    { header: 'Exploitation Scenario', key: 'exploitation', width: 36 },
    { header: 'Impact', key: 'impact', width: 32 },
    { header: 'Recommended Fix', key: 'recommendedFix', width: 40 },
    { header: 'Verification Status', key: 'status', width: 24 }
  ];
  styleHeader(s4.getRow(1));
  s4.views = [{ state: 'frozen', ySplit: 1 }];
  s4.autoFilter = { from: 'A1', to: 'L1' };
  (sec.findings || []).forEach((f) => {
    const r = s4.addRow(f);
    styleDataRow(r);
    styleSeverityCell(r.getCell('severity'), f.severity);
  });

  // ── 5. Endpoint Inventory ────────────────────────────────────────
  const s5 = wb.addWorksheet('Endpoint Inventory');
  s5.columns = [
    { header: 'Endpoint', key: 'endpoint', width: 38 },
    { header: 'HTTP Method', key: 'method', width: 16 },
    { header: 'Authentication Required', key: 'auth', width: 24 },
    { header: 'Expected Roles', key: 'roles', width: 24 },
    { header: 'Source File', key: 'source', width: 28 },
    { header: 'Data Access Restrictions', key: 'restrictions', width: 46 }
  ];
  styleHeader(s5.getRow(1));
  s5.views = [{ state: 'frozen', ySplit: 1 }];
  s5.autoFilter = { from: 'A1', to: 'F1' };
  (sec.endpoints || []).forEach((ep) => styleDataRow(s5.addRow(ep)));

  // ── 6. Dependency Vulnerabilities ────────────────────────────────
  const s6 = wb.addWorksheet('Dependency Vulnerabilities');
  s6.columns = [
    { header: 'Scope', key: 'scope', width: 24 },
    { header: 'Package / Library', key: 'pkg', width: 28 },
    { header: 'Severity', key: 'sev', width: 14 },
    { header: 'Details / Range / SRI', key: 'details', width: 48 },
    { header: 'Production Impact', key: 'impact', width: 36 }
  ];
  styleHeader(s6.getRow(1));
  s6.views = [{ state: 'frozen', ySplit: 1 }];
  s6.autoFilter = { from: 'A1', to: 'E1' };
  [
    ['Production Runtime (Node/Web)', 'scratch/serve.js & Vanilla JS', 'Info', 'Zero runtime npm packages', 'Minimal production supply-chain surface'],
    ['Production External CDN', '@supabase/supabase-js@2 (jsDelivr)', 'Medium', 'Floating @2 major tag; missing SRI hash', 'Recommend pinning exact semver + integrity attribute'],
    ['Production External CDN', 'leaflet@1.9.4 (unpkg)', 'Medium', 'Pinned 1.9.4 JS + CSS; missing SRI hash', 'Recommend adding SRI integrity hashes'],
    ['QA devDependencies (npm audit)', `npm audit total: ${sec.npmAudit?.total || 0}`, (sec.npmAudit?.high || 0) > 0 ? 'Medium' : 'Info', `Critical: ${sec.npmAudit?.critical || 0}, High: ${sec.npmAudit?.high || 0}, Moderate: ${sec.npmAudit?.moderate || 0}`, 'Affects local/CI QA tooling only, never served in production']
  ].forEach(([scope, pkg, sev, details, impact]) => {
    const r = s6.addRow({ scope, pkg, sev, details, impact });
    styleDataRow(r);
    styleSeverityCell(r.getCell('sev'), sev);
  });

  // ── 7. Performance Metrics ───────────────────────────────────────
  const s7 = wb.addWorksheet('Performance Metrics');
  s7.columns = [
    { header: 'Metric', key: 'metric', width: 34 },
    { header: 'Smoke Test (5 VU / 10s)', key: 'smoke', width: 26 },
    { header: 'Baseline Load (100 VU / 60s)', key: 'baseline', width: 28 }
  ];
  styleHeader(s7.getRow(1));
  s7.views = [{ state: 'frozen', ySplit: 1 }];
  const b = perf.baseline || {};
  const sm = perf.smoke || {};
  [
    ['k6 Engine', perf.k6Version || 'N/A', perf.k6Version || 'N/A'],
    ['Virtual Users (Max)', sm.vusMax || 5, b.vusMax || 100],
    ['Test Duration (s)', sm.durationSec || 10, b.durationSec || 60],
    ['Total Requests', sm.totalRequests || 0, b.totalRequests || 0],
    ['Successful Requests', sm.successfulRequests || 0, b.successfulRequests || 0],
    ['Failed Requests', sm.failedRequests || 0, b.failedRequests || 0],
    ['Requests per Second (RPS)', sm.rps || 0, b.rps || 0],
    ['Average Latency (ms)', sm.avgMs || 0, b.avgMs || 0],
    ['Minimum Latency (ms)', sm.minMs || 0, b.minMs || 0],
    ['Median Latency (ms)', sm.medMs || 0, b.medMs || 0],
    ['P90 Latency (ms)', sm.p90Ms || 0, b.p90Ms || 0],
    ['P95 Latency (ms)', sm.p95Ms || 0, b.p95Ms || 0],
    ['P99 Latency (ms)', sm.p99Ms || 0, b.p99Ms || 0],
    ['Maximum Latency (ms)', sm.maxMs || 0, b.maxMs || 0],
    ['Error Rate (%)', `${sm.errorRatePct || 0}%`, `${b.errorRatePct || 0}%`],
    ['Throughput (KB/s)', sm.throughputKBps || 0, b.throughputKBps || 0]
  ].forEach(([metric, smoke, baseline]) => styleDataRow(s7.addRow({ metric, smoke, baseline })));

  // ── 8. Failed Tests ──────────────────────────────────────────────
  const combinedAll = [
    ...(sel.results || []).map(r => Object.assign({ suite: 'Selenium' }, r)),
    ...(app.results || []).map(r => Object.assign({ suite: 'Appium' }, r))
  ];
  const failedAll = combinedAll.filter(r => r.status === 'Failed');
  addTestRowsSheet(wb, 'Failed Tests', failedAll);

  // ── 9. Skipped and Blocked Tests ─────────────────────────────────
  const blockedAll = combinedAll.filter(r => r.status === 'Blocked' || r.status === 'Skipped');
  addTestRowsSheet(wb, 'Skipped and Blocked Tests', blockedAll);

  // ── 10. Recommendations ──────────────────────────────────────────
  const s10 = wb.addWorksheet('Recommendations');
  s10.columns = [
    { header: 'Priority', key: 'prio', width: 14 },
    { header: 'Area', key: 'area', width: 24 },
    { header: 'Issue / Finding', key: 'issue', width: 42 },
    { header: 'Recommended Engineering Action', key: 'action', width: 58 }
  ];
  styleHeader(s10.getRow(1));
  s10.views = [{ state: 'frozen', ySplit: 1 }];
  [
    ['High (App Defect)', 'DOM XSS (SEC-001)', 'js/toast.js:79-80 and banner helpers in js/admin.js:296 / js/auth.js:1480 interpolate strings raw via innerHTML', 'Sanitize/escape title & message text with textContent or escapeHtml() before building toast/banner HTML.'],
    ['Medium', 'HTTP Security Headers (SEC-002)', 'scratch/serve.js responses lack CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy', 'Add standard security headers cleanly in scratch/serve.js and Render headers configuration.'],
    ['Medium', 'CDN Subresource Integrity (SEC-003)', '@supabase/supabase-js@2 and leaflet@1.9.4 loaded without integrity hashes', 'Pin exact Supabase SDK version in index.html and add SHA-384 integrity + crossorigin attributes.'],
    ['Medium', 'Overpass Proxy Rate Limiting (SEC-004)', '/api/overpass sets Access-Control-Allow-Origin: * with unbounded per-IP request rate', 'Restrict ACAO to trusted origins and add lightweight in-memory per-IP rate limiting.'],
    ['Low', 'CI Android Emulator Execution', '302 Appium mobile tests blocked locally due to missing local Android AVD & Appium server', 'Trigger .github/workflows/appium-tests.yml on GitHub Actions to execute full UiAutomator2 Android Chrome + PWA suite.'],
    ['Low', 'Hosted Supabase RLS Verification', 'Live PostgreSQL RLS policies for profiles/vehicles/requests not fully stored in git migrations', 'Export canonical RLS policies via supabase db pull into supabase/migrations/ for automated CI SAST validation.']
  ].forEach(([prio, area, issue, action]) => {
    const r = s10.addRow({ prio, area, issue, action });
    styleDataRow(r);
  });

  await wb.xlsx.writeFile(MASTER_XLSX);
  console.log(`Master Summary Workbook written: ${MASTER_XLSX}`);
}

generateMasterReport().catch((err) => {
  console.error('[Master Report Error]:', err);
  process.exit(1);
});
