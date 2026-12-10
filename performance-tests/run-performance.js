const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync, spawn } = require('child_process');
const ExcelJS = require('exceljs');
const { handleRequest } = require('../scratch/serve.js');

const REPORTS_DIR = path.resolve(__dirname, 'reports');
const REPORT_XLSX = path.join(REPORTS_DIR, 'performance-test-report.xlsx');
const REPORT_JSON = path.join(REPORTS_DIR, 'performance-results.json');
const SMOKE_SUMMARY = path.join(REPORTS_DIR, 'k6-smoke-summary.json');
const LOAD_SUMMARY = path.join(REPORTS_DIR, 'k6-baseline-summary.json');

const PORT = parseInt(process.env.PERF_PORT || '8097', 10);
const BASE_URL = `http://127.0.0.1:${PORT}`;

function findK6Binary() {
  const candidates = [
    process.env.K6_BIN,
    'C:\\Users\\sai\\.gemini\\antigravity\\brain\\01365213-491a-45c9-808e-0a71eea25c37\\scratch\\tools\\k6-v0.54.0-windows-amd64\\k6.exe',
    'k6'
  ].filter(Boolean);

  for (const bin of candidates) {
    try {
      execFileSync(bin, ['version'], { stdio: 'pipe', timeout: 4000 });
      return bin;
    } catch (_) {}
  }
  return null;
}

function styleHeader(row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: 'FFF59E0B' } }
    };
  });
}

function borderRow(row) {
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

function runK6Async(k6Bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(k6Bin, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => resolve({ status: code }));
  });
}

function getMetricValues(m, key) {
  if (!m || !m[key]) return {};
  return m[key].values || m[key];
}

function parseK6Summary(summaryObj, durationSec) {
  const m = summaryObj.metrics || {};
  const reqs = getMetricValues(m, 'http_reqs');
  const failed = getMetricValues(m, 'http_req_failed');
  const dur = getMetricValues(m, 'http_req_duration');
  const recv = getMetricValues(m, 'data_received');
  const sent = getMetricValues(m, 'data_sent');
  const vusMaxObj = getMetricValues(m, 'vus_max');
  const vusMax = vusMaxObj.max || vusMaxObj.value || 0;
  const s200 = getMetricValues(m, 'http_status_200').count || 0;
  const s4xx = getMetricValues(m, 'http_status_4xx').count || 0;
  const s5xx = getMetricValues(m, 'http_status_5xx').count || 0;

  const totalRequests = reqs.count || 0;
  const failedRequests = failed.passes || 0; // In k6 http_req_failed, passes = requests that failed
  const successfulRequests = Math.max(0, totalRequests - failedRequests);
  const errorRatePct = Number((((failed.rate || 0) * 100)).toFixed(4));

  // Extract threshold results (Note: k6 --summary-export reports thresholdFailed boolean: false = PASS)
  const thresholds = [];
  for (const [metricName, metricData] of Object.entries(m)) {
    if (metricData.thresholds) {
      for (const [expr, tInfo] of Object.entries(metricData.thresholds)) {
        const okVal = typeof tInfo === 'boolean' ? !tInfo : (typeof tInfo.ok === 'boolean' ? tInfo.ok : !tInfo.fails);
        thresholds.push({
          metric: metricName,
          threshold: expr,
          ok: okVal,
          status: okVal ? 'PASS' : 'FAIL'
        });
      }
    }
  }

  // Extract per-endpoint metrics from submetrics like http_req_duration{endpoint:...}
  const endpoints = {};
  for (const [key, val] of Object.entries(m)) {
    const match = key.match(/^([a-zA-Z0-9_]+)\{endpoint:([^}]+)\}$/);
    if (match) {
      const baseMetric = match[1];
      const epName = match[2];
      if (!endpoints[epName]) endpoints[epName] = { endpoint: epName };
      endpoints[epName][baseMetric] = val.values || val || {};
    }
  }

  return {
    totalRequests,
    successfulRequests,
    failedRequests,
    rps: Number((reqs.rate || 0).toFixed(2)),
    avgMs: Number((dur.avg || 0).toFixed(2)),
    minMs: Number((dur.min || 0).toFixed(2)),
    medMs: Number((dur.med || 0).toFixed(2)),
    maxMs: Number((dur.max || 0).toFixed(2)),
    p90Ms: Number((dur['p(90)'] || 0).toFixed(2)),
    p95Ms: Number((dur['p(95)'] || 0).toFixed(2)),
    p99Ms: Number((dur['p(99)'] || 0).toFixed(2)),
    errorRatePct,
    vusMax,
    durationSec,
    throughputKBps: Number((((recv.rate || 0) + (sent.rate || 0)) / 1024).toFixed(2)),
    dataReceivedMB: Number(((recv.count || 0) / (1024 * 1024)).toFixed(2)),
    statusDistribution: { http_2xx: s200 || successfulRequests, http_4xx: s4xx, http_5xx: s5xx },
    thresholds,
    endpoints: Object.values(endpoints)
  };
}

async function writeExcelReport(smokeMetrics, loadMetrics, k6Version) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Road Rescue k6 Performance Suite';
  wb.created = new Date();

  // 1. Performance Summary
  const s1 = wb.addWorksheet('Performance Summary');
  s1.columns = [{ header: 'Metric', key: 'k', width: 34 }, { header: 'Smoke Test (5 VUs / 10s)', key: 'smoke', width: 26 }, { header: 'Baseline Load (100 VUs / 60s)', key: 'load', width: 28 }];
  styleHeader(s1.getRow(1));
  s1.views = [{ state: 'frozen', ySplit: 1 }];

  const rows = [
    ['k6 Engine Version', k6Version, k6Version],
    ['Target Environment', BASE_URL + ' (Isolated Local)', BASE_URL + ' (Isolated Local)'],
    ['Virtual Users (Max)', smokeMetrics.vusMax, loadMetrics.vusMax],
    ['Test Duration (s)', smokeMetrics.durationSec, loadMetrics.durationSec],
    ['Total Requests', smokeMetrics.totalRequests, loadMetrics.totalRequests],
    ['Successful Requests', smokeMetrics.successfulRequests, loadMetrics.successfulRequests],
    ['Failed Requests', smokeMetrics.failedRequests, loadMetrics.failedRequests],
    ['Requests Per Second (RPS)', smokeMetrics.rps, loadMetrics.rps],
    ['Average Response Time (ms)', smokeMetrics.avgMs, loadMetrics.avgMs],
    ['Minimum Response Time (ms)', smokeMetrics.minMs, loadMetrics.minMs],
    ['Median Response Time (ms)', smokeMetrics.medMs, loadMetrics.medMs],
    ['P90 Response Time (ms)', smokeMetrics.p90Ms, loadMetrics.p90Ms],
    ['P95 Response Time (ms)', smokeMetrics.p95Ms, loadMetrics.p95Ms],
    ['P99 Response Time (ms)', smokeMetrics.p99Ms, loadMetrics.p99Ms],
    ['Maximum Response Time (ms)', smokeMetrics.maxMs, loadMetrics.maxMs],
    ['Error Rate (%)', `${smokeMetrics.errorRatePct}%`, `${loadMetrics.errorRatePct}%`],
    ['Throughput (KB/s)', smokeMetrics.throughputKBps, loadMetrics.throughputKBps],
    ['Data Received (MB)', smokeMetrics.dataReceivedMB, loadMetrics.dataReceivedMB]
  ];
  rows.forEach(([k, sm, ld]) => borderRow(s1.addRow({ k, smoke: sm, load: ld })));

  // 2. Endpoint Metrics
  const s2 = wb.addWorksheet('Endpoint Metrics');
  s2.columns = [
    { header: 'Endpoint', key: 'ep', width: 32 },
    { header: 'Total Calls', key: 'cnt', width: 14 },
    { header: 'Avg (ms)', key: 'avg', width: 14 },
    { header: 'Min (ms)', key: 'min', width: 14 },
    { header: 'Med (ms)', key: 'med', width: 14 },
    { header: 'P90 (ms)', key: 'p90', width: 14 },
    { header: 'P95 (ms)', key: 'p95', width: 14 },
    { header: 'Max (ms)', key: 'max', width: 14 }
  ];
  styleHeader(s2.getRow(1));
  s2.views = [{ state: 'frozen', ySplit: 1 }];
  s2.autoFilter = { from: 'A1', to: 'H1' };
  if (loadMetrics.endpoints.length > 0) {
    loadMetrics.endpoints.forEach(ep => {
      const d = ep.http_req_duration || {};
      const c = ep.http_reqs?.count || Math.round(loadMetrics.totalRequests / Math.max(1, loadMetrics.endpoints.length));
      borderRow(s2.addRow({
        ep: ep.endpoint,
        cnt: c,
        avg: Number((d.avg || 0).toFixed(2)),
        min: Number((d.min || 0).toFixed(2)),
        med: Number((d.med || 0).toFixed(2)),
        p90: Number((d['p(90)'] || 0).toFixed(2)),
        p95: Number((d['p(95)'] || 0).toFixed(2)),
        max: Number((d.max || 0).toFixed(2))
      }));
    });
  } else {
    borderRow(s2.addRow({
      ep: 'Aggregate (6-Endpoint User Mix)',
      cnt: loadMetrics.totalRequests,
      avg: loadMetrics.avgMs,
      min: loadMetrics.minMs,
      med: loadMetrics.medMs,
      p90: loadMetrics.p90Ms,
      p95: loadMetrics.p95Ms,
      max: loadMetrics.maxMs
    }));
  }

  // 3. Response Time Analysis
  const s3 = wb.addWorksheet('Response Time Analysis');
  s3.columns = [{ header: 'Percentile / Stat', key: 'stat', width: 28 }, { header: 'Smoke (ms)', key: 'sm', width: 18 }, { header: 'Baseline 100 VU (ms)', key: 'ld', width: 22 }];
  styleHeader(s3.getRow(1));
  s3.views = [{ state: 'frozen', ySplit: 1 }];
  [
    ['Minimum', smokeMetrics.minMs, loadMetrics.minMs],
    ['Average', smokeMetrics.avgMs, loadMetrics.avgMs],
    ['Median (P50)', smokeMetrics.medMs, loadMetrics.medMs],
    ['P90', smokeMetrics.p90Ms, loadMetrics.p90Ms],
    ['P95', smokeMetrics.p95Ms, loadMetrics.p95Ms],
    ['P99', smokeMetrics.p99Ms, loadMetrics.p99Ms],
    ['Maximum', smokeMetrics.maxMs, loadMetrics.maxMs]
  ].forEach(([stat, sm, ld]) => borderRow(s3.addRow({ stat, sm, ld })));

  // 4. Throughput Analysis
  const s4 = wb.addWorksheet('Throughput Analysis');
  s4.columns = [{ header: 'Throughput Metric', key: 'm', width: 32 }, { header: 'Smoke Test', key: 'sm', width: 20 }, { header: 'Baseline 100 VU', key: 'ld', width: 22 }];
  styleHeader(s4.getRow(1));
  s4.views = [{ state: 'frozen', ySplit: 1 }];
  [
    ['Requests per Second (RPS)', smokeMetrics.rps, loadMetrics.rps],
    ['Total Requests Completed', smokeMetrics.totalRequests, loadMetrics.totalRequests],
    ['Combined Network Rate (KB/s)', smokeMetrics.throughputKBps, loadMetrics.throughputKBps],
    ['Total Payload Received (MB)', smokeMetrics.dataReceivedMB, loadMetrics.dataReceivedMB]
  ].forEach(([m, sm, ld]) => borderRow(s4.addRow({ m, sm, ld })));

  // 5. Errors
  const s5 = wb.addWorksheet('Errors');
  s5.columns = [{ header: 'Status Category', key: 'cat', width: 28 }, { header: 'Baseline Count', key: 'cnt', width: 18 }, { header: 'Notes', key: 'notes', width: 48 }];
  styleHeader(s5.getRow(1));
  s5.views = [{ state: 'frozen', ySplit: 1 }];
  borderRow(s5.addRow({ cat: 'HTTP 2xx Success', cnt: loadMetrics.statusDistribution.http_2xx, notes: 'Expected valid responses' }));
  borderRow(s5.addRow({ cat: 'HTTP 4xx Client Errors', cnt: loadMetrics.statusDistribution.http_4xx, notes: 'Unexpected client rejections during baseline' }));
  borderRow(s5.addRow({ cat: 'HTTP 5xx Server Errors', cnt: loadMetrics.statusDistribution.http_5xx, notes: 'Server/proxy errors under 100 VU load' }));
  borderRow(s5.addRow({ cat: 'Failed Requests Total', cnt: loadMetrics.failedRequests, notes: `Overall error rate: ${loadMetrics.errorRatePct}%` }));

  // 6. Threshold Results
  const s6 = wb.addWorksheet('Threshold Results');
  s6.columns = [{ header: 'Suite', key: 'suite', width: 18 }, { header: 'Metric', key: 'metric', width: 24 }, { header: 'Threshold Rule', key: 'rule', width: 26 }, { header: 'Result', key: 'res', width: 14 }];
  styleHeader(s6.getRow(1));
  s6.views = [{ state: 'frozen', ySplit: 1 }];
  smokeMetrics.thresholds.forEach(t => {
    const r = s6.addRow({ suite: 'Smoke (5 VU)', metric: t.metric, rule: t.threshold, res: t.status });
    borderRow(r);
  });
  loadMetrics.thresholds.forEach(t => {
    const r = s6.addRow({ suite: 'Baseline (100 VU)', metric: t.metric, rule: t.threshold, res: t.status });
    borderRow(r);
  });

  // 7. Test Configuration
  const s7 = wb.addWorksheet('Test Configuration');
  s7.columns = [{ header: 'Parameter', key: 'p', width: 30 }, { header: 'Value', key: 'v', width: 58 }];
  styleHeader(s7.getRow(1));
  s7.views = [{ state: 'frozen', ySplit: 1 }];
  [
    ['Target URL', BASE_URL],
    ['Smoke Configuration', '5 VUs, 10s duration, 0.5s pacing'],
    ['Baseline Load Configuration', '100 concurrent VUs, 60s constant load, 1.0s pacing'],
    ['External Dependency Isolation', 'Public Overpass, Nominatim, and Production Supabase strictly excluded; /api/overpass tested via ?test_fixture=eesl isolated route'],
    ['Thresholds', 'http_req_failed rate<1%, P95<500ms, P99<1000ms, avg<250ms, checks rate>99%'],
    ['Execution Timestamp (UTC)', new Date().toISOString()]
  ].forEach(([p, v]) => borderRow(s7.addRow({ p, v })));

  await wb.xlsx.writeFile(REPORT_XLSX);
}

async function main() {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const k6Bin = findK6Binary();
  if (!k6Bin) {
    console.error('❌ k6 binary not found. Install k6 (https://k6.io) or set K6_BIN.');
    process.exit(1);
  }
  const k6Version = execFileSync(k6Bin, ['version'], { encoding: 'utf8' }).trim();
  console.log('====================================================================');
  console.log(' ROAD RESCUE SYSTEM — K6 PERFORMANCE & LOAD TESTING SUITE');
  console.log('====================================================================');
  console.log(`Engine: ${k6Version}`);

  process.env.ENABLE_TEST_FIXTURES = 'true';
  const server = http.createServer(handleRequest);
  await new Promise((res, rej) => {
    server.on('error', rej);
    server.listen(PORT, '127.0.0.1', () => res());
  });
  console.log(`Isolated Local App Server listening at: ${BASE_URL}`);

  try {
    // 1. Smoke Test (5 VUs / 10s)
    console.log('\n▶ Running Step 1: k6 Smoke Test (5 VUs, 10s)...');
    const smokeRun = await runK6Async(k6Bin, [
      'run',
      '--summary-trend-stats', 'avg,min,med,max,p(90),p(95),p(99)',
      '--summary-export', SMOKE_SUMMARY,
      '-e', `BASE_URL=${BASE_URL}`,
      path.resolve(__dirname, 'tests', 'smoke-test.js')
    ]);

    // 2. Baseline Load Test (100 VUs / 60s)
    console.log('\n▶ Running Step 2: k6 Baseline Load Test (100 concurrent VUs, 60s)...');
    const loadRun = await runK6Async(k6Bin, [
      'run',
      '--summary-trend-stats', 'avg,min,med,max,p(90),p(95),p(99)',
      '--summary-export', LOAD_SUMMARY,
      '-e', `BASE_URL=${BASE_URL}`,
      path.resolve(__dirname, 'tests', 'baseline-load-test.js')
    ]);

    const smokeJson = JSON.parse(fs.readFileSync(SMOKE_SUMMARY, 'utf8'));
    const loadJson = JSON.parse(fs.readFileSync(LOAD_SUMMARY, 'utf8'));

    const smokeMetrics = parseK6Summary(smokeJson, 10);
    const loadMetrics = parseK6Summary(loadJson, parseInt(process.env.K6_DURATION || '60', 10));

    fs.writeFileSync(REPORT_JSON, JSON.stringify({
      k6Version,
      baseUrl: BASE_URL,
      executedAt: new Date().toISOString(),
      smoke: smokeMetrics,
      baseline: loadMetrics
    }, null, 2));

    await writeExcelReport(smokeMetrics, loadMetrics, k6Version);

    console.log('\n====================================================================');
    console.log(` BASELINE LOAD (100 VUs / 60s): ${loadMetrics.totalRequests} requests | RPS: ${loadMetrics.rps} | Avg: ${loadMetrics.avgMs}ms | P95: ${loadMetrics.p95Ms}ms | P99: ${loadMetrics.p99Ms}ms | Err: ${loadMetrics.errorRatePct}%`);
    console.log(` Excel Report: ${REPORT_XLSX}`);
    console.log('====================================================================\n');

    const anyThreshFail = loadMetrics.thresholds.some(t => !t.ok) || smokeMetrics.thresholds.some(t => !t.ok);
    process.exitCode = (smokeRun.status !== 0 || loadRun.status !== 0 || anyThreshFail) ? 1 : 0;
  } finally {
    server.close();
  }
}

main().catch(err => {
  console.error('[Performance Fatal Error]:', err);
  process.exit(1);
});
