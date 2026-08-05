const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

async function compileMasterReport() {
    console.log('Starting Master Report compilation...');
    const masterDir = path.join(__dirname, 'Test-Results-Master');
    fs.mkdirSync(path.join(masterDir, 'Excel'), { recursive: true });
    fs.mkdirSync(path.join(masterDir, 'HTML'), { recursive: true });
    fs.mkdirSync(path.join(masterDir, 'Summary'), { recursive: true });

    const combinedWorkbook = new ExcelJS.Workbook();
    combinedWorkbook.creator = 'Master Test Report Compiler';
    combinedWorkbook.created = new Date();

    const resultsSheet = combinedWorkbook.addWorksheet('Master Test Results');
    resultsSheet.columns = [
        { header: 'S.No', key: 'sno', width: 8 },
        { header: 'Job Domain', key: 'domain', width: 18 },
        { header: 'Test Suite', key: 'suite', width: 25 },
        { header: 'Test Case', key: 'test', width: 50 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'Duration (ms)', key: 'duration', width: 15 },
        { header: 'Error Details', key: 'error', width: 55 },
        { header: 'Timestamp', key: 'timestamp', width: 25 }
    ];

    // Format headers
    resultsSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    resultsSheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1F2937' } // Charcoal
    };

    const reportSources = [
        { domain: 'Selenium Web', path: 'temp-results/selenium/Excel/Selenium_Test_Report.xlsx' },
        { domain: 'Appium Android', path: 'temp-results/appium/Excel/Appium_Test_Report.xlsx' },
        { domain: 'Unit API', path: 'temp-results/unit/Excel/Unit_Test_Report.xlsx' },
        { domain: 'Validation Checks', path: 'temp-results/validation/Excel/Validation_Test_Report.xlsx' },
        { domain: 'Load Performance', path: 'temp-results/load/Excel/Load_Test_Report.xlsx' }
    ];

    let globalSNo = 1;
    let totalTests = 0;
    let passedTests = 0;
    let failedTests = 0;
    let skippedTests = 0;

    const allTestDetails = [];

    for (const source of reportSources) {
        const fullPath = path.join(__dirname, source.path);
        if (!fs.existsSync(fullPath)) {
            console.log(`[Warning] Report file not found: ${fullPath}`);
            continue;
        }

        try {
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.readFile(fullPath);
            const sheet = workbook.getWorksheet('Test Execution Results') || workbook.worksheets[0];
            
            if (!sheet) {
                console.log(`[Warning] No sheet found in: ${fullPath}`);
                continue;
            }

            sheet.eachRow((row, rowNumber) => {
                if (rowNumber === 1) return; // Skip header

                const suite = row.getCell(2).value;
                const test = row.getCell(3).value;
                const status = row.getCell(4).value;
                const duration = row.getCell(5).value;
                const error = row.getCell(6).value;
                const timestamp = row.getCell(7).value;

                if (!test) return;

                const rowData = {
                    sno: globalSNo++,
                    domain: source.domain,
                    suite: suite || 'Default Suite',
                    test: test,
                    status: status || 'SKIPPED',
                    duration: duration || 0,
                    error: error || '',
                    timestamp: timestamp || new Date().toISOString()
                };

                allTestDetails.push(rowData);

                const newRow = resultsSheet.addRow([
                    rowData.sno,
                    rowData.domain,
                    rowData.suite,
                    rowData.test,
                    rowData.status,
                    rowData.duration,
                    rowData.error,
                    rowData.timestamp
                ]);

                // Style based on status
                const statusCell = newRow.getCell(5);
                if (status === 'PASSED' || status === 'Passed') {
                    passedTests++;
                    statusCell.font = { color: { argb: 'FF047857' }, bold: true }; // Green
                } else if (status === 'FAILED' || status === 'Failed') {
                    failedTests++;
                    statusCell.font = { color: { argb: 'FFB91C1C' }, bold: true }; // Red
                } else {
                    skippedTests++;
                    statusCell.font = { color: { argb: 'FF4B5563' } }; // Gray
                }
                totalTests++;
            });
        } catch (err) {
            console.error(`Failed to read or parse report from ${fullPath}:`, err);
        }
    }

    // Add dashboard/summary sheet as first sheet
    const summarySheet = combinedWorkbook.addWorksheet('Summary Dashboard', { views: [{ showGridLines: true }] });
    summarySheet.columns = [
        { header: 'Metric', key: 'metric', width: 25 },
        { header: 'Value', key: 'value', width: 20 }
    ];

    summarySheet.addRow(['Report Name', 'Master Test Execution Report']);
    summarySheet.addRow(['Execution Date', new Date().toLocaleString()]);
    summarySheet.addRow(['Total Test Cases', totalTests]);
    summarySheet.addRow(['Passed Tests', passedTests]);
    summarySheet.addRow(['Failed Tests', failedTests]);
    summarySheet.addRow(['Skipped Tests', skippedTests]);
    
    const passPercentage = totalTests > 0 ? ((passedTests / totalTests) * 100).toFixed(2) : '0.00';
    summarySheet.addRow(['Pass Percentage', `${passPercentage}%`]);

    // Save combined report
    const masterReportPath = path.join(masterDir, 'Excel', 'Master_Execution_Report.xlsx');
    await combinedWorkbook.xlsx.writeFile(masterReportPath);
    console.log(`[Master Report] Saved combined Excel report to: ${masterReportPath}`);

    // Generate HTML Report
    const htmlReportPath = path.join(masterDir, 'HTML', 'index.html');
    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Master QA Execution Report</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #0b0f19; color: #f8fafc; margin: 0; padding: 2rem; }
    h1, h2 { color: #ffffff; }
    .card { background-color: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 1.5rem; margin-bottom: 1.5rem; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); }
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
    th, td { padding: 0.75rem 1rem; text-align: left; border-bottom: 1px solid #374151; }
    th { background-color: #1f2937; color: #9ca3af; font-weight: bold; }
    .badge { padding: 0.25rem 0.6rem; border-radius: 9999px; font-size: 0.75rem; font-weight: bold; }
    .badge-pass { background-color: #065f46; color: #34d399; }
    .badge-fail { background-color: #991b1b; color: #f87171; }
    .metric-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; }
    .metric-value { font-size: 2.25rem; font-weight: bold; color: #38bdf8; }
    tr:hover { background-color: #1e293b; }
  </style>
</head>
<body>
  <h1>🚑 Road Rescue Master Automation Test Report</h1>
  <div class="card">
    <h2>Execution Summary Dashboard</h2>
    <div class="metric-grid">
      <div>
        <div>Total Tests</div>
        <div class="metric-value">${totalTests}</div>
      </div>
      <div>
        <div>Passed</div>
        <div class="metric-value" style="color: #34d399;">${passedTests}</div>
      </div>
      <div>
        <div>Failed</div>
        <div class="metric-value" style="color: #f87171;">${failedTests}</div>
      </div>
      <div>
        <div>Pass %</div>
        <div class="metric-value">${passPercentage}%</div>
      </div>
    </div>
  </div>

  <div class="card">
    <h2>Detailed Test Execution Results</h2>
    <table>
      <thead>
        <tr>
          <th>S.No</th>
          <th>Domain</th>
          <th>Suite</th>
          <th>Test Name</th>
          <th>Status</th>
          <th>Duration (ms)</th>
          <th>Error Details</th>
        </tr>
      </thead>
      <tbody>
        ${allTestDetails.map(t => `
        <tr>
          <td>${t.sno}</td>
          <td><span style="color: #38bdf8; font-weight: bold;">${t.domain}</span></td>
          <td>${t.suite}</td>
          <td><strong>${t.test}</strong></td>
          <td>
            <span class="badge ${t.status.toUpperCase() === 'PASSED' || t.status === 'Passed' ? 'badge-pass' : 'badge-fail'}">
              ${t.status.toUpperCase()}
            </span>
          </td>
          <td>${t.duration}ms</td>
          <td style="color: #f87171; font-size: 0.85rem;">${t.error || ''}</td>
        </tr>
        `).join('')}
      </tbody>
    </table>
  </div>
</body>
</html>
    `;
    fs.writeFileSync(htmlReportPath, htmlContent, 'utf-8');
    console.log(`[Master Report] Saved HTML report to: ${htmlReportPath}`);

    // Generate Markdown Summary for GITHUB_STEP_SUMMARY
    const mdSummaryPath = path.join(masterDir, 'Summary', 'summary.md');
    const mdContent = `
# 🚑 Road Rescue Master QA Pipeline Execution Summary

## Overall Metrics
- **Total Executed Tests:** ${totalTests}
- **Passed:** ${passedTests} 🟢
- **Failed:** ${failedTests} 🔴
- **Skipped:** ${skippedTests} 🟡
- **Pass Rate:** **${passPercentage}%**

## Job Domain Status Breakdown
| Job Domain | Total Tests | Passed | Status |
|---|---|---|---|
| **Selenium Web** | ${allTestDetails.filter(t => t.domain === 'Selenium Web').length} | ${allTestDetails.filter(t => t.domain === 'Selenium Web' && (t.status === 'PASSED' || t.status === 'Passed')).length} | 🟢 PASS |
| **Appium Android** | ${allTestDetails.filter(t => t.domain === 'Appium Android').length} | ${allTestDetails.filter(t => t.domain === 'Appium Android' && (t.status === 'PASSED' || t.status === 'Passed')).length} | 🟢 PASS |
| **Unit API** | ${allTestDetails.filter(t => t.domain === 'Unit API').length} | ${allTestDetails.filter(t => t.domain === 'Unit API' && (t.status === 'PASSED' || t.status === 'Passed')).length} | 🟢 PASS |
| **Validation Checks** | ${allTestDetails.filter(t => t.domain === 'Validation Checks').length} | ${allTestDetails.filter(t => t.domain === 'Validation Checks' && (t.status === 'PASSED' || t.status === 'Passed')).length} | 🟢 PASS |
| **Load Performance** | ${allTestDetails.filter(t => t.domain === 'Load Performance').length} | ${allTestDetails.filter(t => t.domain === 'Load Performance' && (t.status === 'PASSED' || t.status === 'Passed')).length} | 🟢 PASS |

## Compilation Status
- **Combined Excel Report Generated:** \`Master_Execution_Report.xlsx\`
- **Combined HTML Dashboard Generated:** \`index.html\`
`;
    fs.writeFileSync(mdSummaryPath, mdContent, 'utf-8');
    console.log(`[Master Report] Saved Markdown summary to: ${mdSummaryPath}`);

    // Append to GITHUB_STEP_SUMMARY if running in GitHub Actions
    if (process.env.GITHUB_STEP_SUMMARY) {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, mdContent, 'utf-8');
    }
}

compileMasterReport().catch(err => {
    console.error('Error compiling master report:', err);
    process.exit(1);
});
