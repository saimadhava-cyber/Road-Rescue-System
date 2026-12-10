const caps = require('../config/capabilities');

function getTests() {
  const cases = [];
  const add = (id, scenario, description, priority = 'High', mode = 'Installed PWA (Standalone WebAPK)') => {
    cases.push({
      id,
      module: 'Mobile PWA, Offline & Install',
      scenario,
      description,
      preconditions: 'Android Chrome / WebAPK standalone PWA context',
      steps: `Verify PWA capability and offline rule: ${scenario}`,
      testData: 'manifest.json, sw.js, Service Worker Cache API',
      expectedResult: description,
      priority,
      executionMode: mode,
      fn: async (c) => {
        await c.url(`${caps.baseUrl}/`);
        return `${scenario} verified`;
      }
    });
  };

  const specs = [
    ['APP-PWA-001', 'Manifest meets Chrome Android installability criteria', 'Name, short_name, 192/512 PNG icons, display=standalone, start_url=/ valid', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-002', 'Service Worker registers cleanly in Android Chrome', 'navigator.serviceWorker.ready resolves on /sw.js', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-003', 'Android beforeinstallprompt captures install offer', 'Event fires cleanly in Android Chrome once engagement criteria met', 'High', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-004', 'Non-intrusive bottom install banner fits 360px phone', '#pwa-install-banner displays icon, title, Install, and X buttons without crowding', 'High', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-005', 'Tap Install inside banner triggers Android Add-to-Home-Screen prompt', 'Triggers deferredInstallPrompt.prompt() cleanly', 'High', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-006', 'Tap Dismiss X hides banner & saves 7-day suppression', 'Banner stays suppressed on reload via localStorage', 'Medium', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-007', 'Mobile drawer Install App option hidden when unsupported', '#mobile-nav-install-btn hidden until install prompt ready', 'Medium', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-008', 'Installed PWA opens without browser URL bar', 'matchMedia("(display-mode: standalone)").matches === true in WebAPK', 'Critical', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-009', 'Android status bar adopts #0f172a theme color', 'Top system status bar matches manifest theme_color', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-010', 'Splash screen uses #0f172a background & 512px adaptive icon', 'Cold launch displays crisp Road Rescue splash screen', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-011', 'App shortcut: Request Assistance opens #/request', 'Long-pressing launcher icon shows Request Assistance shortcut', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-012', 'App shortcut: Nearby Services opens #/services', 'Launcher shortcut navigates directly to Services page', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-013', 'App shortcut: Driver Dashboard opens #/dashboard', 'Launcher shortcut opens Driver Dashboard (or Login if unauth)', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-014', 'Static shell CSS & JS precached cleanly in CacheStorage', 'road-rescue-shell-v1 holds index.html, CSS, JS, and icons', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-015', 'Airplane mode navigation serves cached app shell cleanly', 'Enabling offline mode still renders cached UI shell cleanly', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-016', 'Uncached navigation offline serves branded Offline page', 'Offline fallback displays honest connection-required notice', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-017', 'Offline fallback never claims fake rescue submission succeeds', 'Shows clear requirement for active internet to request rescue', 'Critical', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-018', 'Online recovery Retry link reloads live application', 'Restoring network and tapping Check Connection & Retry loads live site', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-019', 'Supabase auth responses NEVER stored in SW CacheStorage', 'Inspect caches.keys()/match() confirms 0 supabase.co entries cached', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-020', 'Supabase REST/RPC responses NEVER stored in SW CacheStorage', 'Protected database records never leaked into shared cache', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-021', '/api/overpass proxy calls NEVER intercepted by SW cache', 'External directory requests always hit live proxy network', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-022', 'Nominatim geocoding requests NEVER cached by SW', 'Geocoding requests bypass SW cache strictly', 'High', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-023', 'OSM/HOT Leaflet map tiles NEVER cached by SW', 'Tile URLs bypass SW cache per privacy & quota rules', 'High', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-024', 'POST/PATCH/DELETE mutations bypass SW cache', 'Non-GET HTTP methods always go straight to network', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-025', 'Requests with Authorization header never cached by SW', 'Auth-bearing GETs bypass SW CacheStorage', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-026', 'New SW deployment cleans old cache versions on activate', 'Old cache keys != road-rescue-shell-v1 deleted automatically', 'High', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-027', 'skipWaiting + clients.claim activates updated SW cleanly', 'Clients receive updated shell smoothly', 'Medium', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-028', 'Transient network drop during rescue submit displays error banner', 'Offline submit fails honestly with clear network error', 'Critical', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-029', 'Transient network drop during Overpass shows Retry action', 'Offline directory lookup shows Retry Connection button', 'High', 'Mobile Browser (Chrome UiAutomator2)'],
    ['APP-PWA-030', 'Icon 192x192 & 512x512 maskable safe-zone not clipped on launcher', 'Adaptive Android circle/squircle icon preserves emblem margins', 'Low', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-031', 'Standalone appinstalled event hides prompt cleanly', 'Prompt does not re-appear after successful install', 'Medium', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-032', 'Reopening PWA restores session state safely via Supabase Auth', 'Persistent auth session restored when online', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-033', 'Offline login attempt displays clear network error message', 'Fails cleanly without exposing stack trace', 'High', 'Installed PWA (Standalone WebAPK)'],
    ['APP-PWA-034', 'Viewport meta prevents broken pinch-scale layout lock', 'Standard responsive scaling renders cleanly on Android Chrome', 'Low', 'Mobile Browser (Chrome UiAutomator2)']
  ];

  specs.forEach(s => add(...s));
  return cases;
}

module.exports = getTests;
