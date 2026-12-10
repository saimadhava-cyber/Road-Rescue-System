# Road Rescue System — Automated QA, Security & Performance Testing Guide

## 1. Testing Architecture Overview

The Road Rescue System QA automation suite validates all layers of the application without modifying production Supabase tables, RLS policies, authentication flows, or live external directories:

| Layer | Directory / Entry Point | Engine / Stack | Scope |
| :--- | :--- | :--- | :--- |
| **Web Frontend E2E** | `selenium-tests/run-all.js` | Selenium WebDriver + Chrome/ChromeDriver | 319 test cases across 11 modules (`SEL-*`) |
| **Mobile E2E (Android & PWA)** | `appium-tests/run-all.js` | WebdriverIO + Appium UiAutomator2 + Android Chrome | 302 test cases across 10 modules (`APP-*`), distinguishing Chrome mobile web vs installed standalone PWA |
| **Security Assessment (SAST/DAST/Secrets)** | `security-tests/run-security-audit.js` | Custom SAST + local DAST + read-only Supabase anon probes + Gitleaks + `npm audit` (+ Semgrep & Trivy in CI) | 20 API/RPC endpoints, secret leakage checks, XSS/header/CORS/path traversal probes |
| **Performance & Load Testing** | `performance-tests/run-performance.js` | Grafana `k6` (smoke + 100 VU × 60s baseline) | Isolated local static shell + `/api/overpass?test_fixture=eesl` proxy (zero external/production load) |
| **Master Report Aggregator** | `scripts/generate-master-report.js` | ExcelJS | Combines Selenium, Appium, Security, and Performance JSON results into `Test Reports/master-test-summary.xlsx` |

---

## 2. Required Tools & Local Installation

### Required for All Suites
- **Node.js v20+** and **npm v10+**
- **Google Chrome** (Selenium Manager automatically resolves matching ChromeDriver)

### Required for k6 Performance Testing
- **Grafana k6 CLI (`>= 0.50`)** in `PATH` or configured via `K6_BIN` environment variable.
  - Windows: `winget install k6 --source winget` (or portable `k6.exe` referenced via `$env:K6_BIN`)
  - Linux/macOS: `brew install k6` or official apt/binary package

### Required for Secret Scanning & CI Scanners
- **Gitleaks (`>= 8.21`)** in `PATH` or configured via `GITLEAKS_BIN` (`.gitleaks.toml` configures allowlists for `node_modules/` and intentionally public `sb_publishable_` keys).
- **Semgrep** & **Trivy** (optional locally; executed natively inside `.github/workflows/security-review.yml`).

### Required for Live Appium Mobile Execution
- **Java 17+** (`JAVA_HOME`)
- **Android SDK + Platform Tools (`adb`) + Android Emulator / AVD** (or physical Android device with USB debugging enabled)
- **Appium v2** + **UiAutomator2 driver** + ChromeDriver autodownload:
  ```bash
  npm install -g appium@2.11.5
  appium driver install uiautomator2@3.9.4
  appium --address 127.0.0.1 --port 4723 --allow-insecure chromedriver_autodownload
  ```

### Project Test Dependencies
Run inside `Road_Rescue_app2 - BackUp-Copy`:
```bash
npm install
```

---

## 3. Local Execution Commands

### Selenium Web E2E Suite (Starts & Cleans Up Isolated Server on Port 8095)
```bash
node selenium-tests/run-all.js
# Optional headless toggle:
HEADLESS=true node selenium-tests/run-all.js
```
**Output:** `selenium-tests/reports/selenium-test-report.xlsx`, `selenium-results.json`, and failure screenshots under `selenium-tests/reports/screenshots/`.

### Appium Mobile E2E Suite (Android Chrome & Installed PWA)
```bash
# Start Appium server + app server first if running against an active emulator/device:
APPIUM_HOST=127.0.0.1 APPIUM_PORT=4723 APPIUM_BASE_URL=http://10.0.2.2:8096 node appium-tests/run-all.js
```
If no Android emulator or Appium server is running locally, `appium-tests/run-all.js` detects the environment gap honestly, records all 302 test cases as `Blocked` with explicit preflight diagnostics, and exports `appium-tests/reports/appium-test-report.xlsx`. Set `REQUIRE_APPIUM_EXECUTION=true` in CI to enforce non-zero exit when Appium cannot start.

### Security Assessment (SAST, Local DAST, Secrets, Dependency Audit)
```bash
node security-tests/run-security-audit.js
```
**Outputs:** `Vulnerability Test Results/` (`backend-inventory.md`, `security-review.md`, `executive-summary.md`, `dependency-report.md`, `endpoint-inventory.xlsx`, `findings.xlsx`) and `security-tests/reports/security-summary.json`.

### Performance & Baseline Load Suite (k6 Smoke + 100 VU × 60s)
```bash
node performance-tests/run-performance.js
```
**Outputs:** `performance-tests/reports/performance-test-report.xlsx` and `performance-results.json`.

### Generate Master Aggregated Workbook
```bash
node scripts/generate-master-report.js
```
**Output:** `Test Reports/master-test-summary.xlsx`.

---

## 4. GitHub Actions CI/CD Workflows & Secrets

All 4 workflows are defined in `.github/workflows/` and run independently so slow emulator or load jobs never unnecessarily block web or security checks:

| Workflow File | Triggers | Artifact Name | Notes |
| :--- | :--- | :--- | :--- |
| `.github/workflows/selenium-tests.yml` | `push`, `pull_request`, `workflow_dispatch` | `selenium-test-reports` | Ubuntu + Chrome headless E2E suite |
| `.github/workflows/appium-tests.yml` | `workflow_dispatch`, `push` (`main`), `pull_request` (with `run-mobile` label) | `appium-test-reports` | macOS runner + Android API 34 Emulator + Appium 2 (`10.0.2.2:8096`) |
| `.github/workflows/security-review.yml` | `push`, `pull_request`, `workflow_dispatch` | `security-test-reports` | Semgrep, Trivy, Gitleaks, `npm audit`, Dependency Review, custom SAST/DAST; fails gate **only** on confirmed `Critical` findings |
| `.github/workflows/performance-tests.yml` | `workflow_dispatch`, `push` (`main`), `pull_request` (with `run-perf` label) | `performance-test-reports` | k6 Smoke (5 VUs/10s) + Baseline (100 VUs/60s) against isolated Node server |

### GitHub Secrets
- `GITHUB_TOKEN`: automatically provided by GitHub Actions (used by Gitleaks & Dependency Review).
- `SEMGREP_APP_TOKEN` *(optional)*: required only if syncing Semgrep findings to Semgrep Cloud App; standard OSS rulesets (`p/javascript`, `p/security-audit`, `p/owasp-top-ten`) run cleanly without paid credentials.
- **No production Supabase `service_role` keys or user passwords are required or stored.**

### Downloading Excel Artifacts from GitHub Actions
1. Open your repository on GitHub → **Actions** tab.
2. Select the workflow run (`Selenium Web E2E Tests`, `Appium Mobile E2E Tests`, `Backend & Frontend Security Review`, or `k6 Performance & Baseline Load Tests`).
3. Scroll down to the **Artifacts** section at the bottom of the run summary page.
4. Click `selenium-test-reports`, `appium-test-reports`, `security-test-reports`, or `performance-test-reports` (uploaded with `if: always()`, so evidence is downloadable even if tests fail).

---

## 5. Assessment Scope & Limitations

- **Supabase Backend Configuration:** Database table RLS policies outside `supabase/migrations/20261023_osm_business_integration.sql` live in the hosted Supabase project and are assessed via read-only unauthenticated `anon` probes (`HTTP 401` blocked verified locally or flagged when network-restricted), not direct database introspection.
- **Safety Isolation:** Browser E2E tests intercept `supabase.co/rest/v1/*`, `/nominatim.openstreetmap.org/*`, and mocked `/api/overpass` routes so zero synthetic test accounts or dispatch records pollute production Supabase tables.
- **External API Load Restriction:** Performance load tests (`100 VUs × 60s`) intentionally hit ONLY local `scratch/serve.js` static shell assets and `/api/overpass?test_fixture=eesl` to avoid hammering public Overpass/Nominatim rate limits or production Supabase quotas.
- **Mobile Emulator Availability:** Physical/emulator UiAutomator2 interactions cannot run on developer workstations lacking Android Emulator AVDs or Appium 2 and must be executed via `.github/workflows/appium-tests.yml` or an attached Android device.

---

## 6. Troubleshooting

- **Port already in use (`EADDRINUSE`):** Override ports via environment variables: `SELENIUM_PORT`, `PERF_PORT`, `SECURITY_PORT`, or `PORT`.
- **ChromeDriver version mismatch:** Selenium Manager (bundled with `selenium-webdriver`) automatically fetches the matching driver; remove stale global `chromedriver` binaries from `PATH` if an outdated binary intercepts it.
- **`k6` not found:** Set `K6_BIN=/path/to/k6` before running `node performance-tests/run-performance.js`.
- **`Gitleaks` flags `node_modules`:** Ensure `.gitleaks.toml` exists at the repository root; Windows backslash-safe path allowlists (`node_modules`) prevent third-party dependencies from being scanned.
- **Appium emulator fails to load localhost:** Use `http://10.0.2.2:<PORT>` inside the Android Emulator to reach the host loopback interface.
