/* ================================================================
   ROAD RESCUE SYSTEM — Supabase Client Configuration & Init
   ================================================================
   Initializes the official Supabase JavaScript client for the
   Road Rescue System frontend.

   BEGINNER GUIDE & CONFIGURATION:
   ----------------------------------------------------------------
   Enter your Supabase credentials in the two variables below:
   - SUPABASE_URL: Your project's unique API endpoint URL.
   - SUPABASE_PUBLISHABLE_KEY: Your project's public client key
     (Publishable key `sb_publishable_...` or Anon key).

   SECURITY NOTICE:
   - The Publishable/Anon key is SAFE to use in frontend code
     because Supabase protects all database access using
     Row Level Security (RLS) policies.
   - NEVER put a "service_role" key, secret key, or database
     password in this file or anywhere in frontend code!
   ================================================================ */

(function () {
  'use strict';

  // Global application namespace
  window.RoadRescue = window.RoadRescue || {};

  // ─────────────────────────────────────────────────────────────
  // 1. SUPABASE CREDENTIALS (ENTER YOUR VALUES HERE)
  // ─────────────────────────────────────────────────────────────
  var SUPABASE_URL = 'https://kgarhkmpnfpgruhqxnnq.supabase.co';
  var SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__gWc2vfbof_kBftuSFZ5vw_5CDz4Oni';

  // ─────────────────────────────────────────────────────────────
  // 2. CLIENT INITIALIZATION
  // ─────────────────────────────────────────────────────────────
  var client = null;
  var initError = null;

  try {
    // Verify that the official Supabase library has loaded via CDN
    if (typeof window.supabase === 'undefined' || typeof window.supabase.createClient !== 'function') {
      initError = 'Supabase JS library not loaded. Ensure the CDN script tag is included in index.html before supabaseClient.js.';
      console.warn('⚠️ [Road Rescue - Supabase]:', initError);
    } else if (!SUPABASE_URL || SUPABASE_URL.indexOf('supabase.co') === -1) {
      initError = 'Invalid or missing SUPABASE_URL.';
      console.warn('⚠️ [Road Rescue - Supabase]:', initError);
    } else if (!SUPABASE_PUBLISHABLE_KEY) {
      initError = 'Missing SUPABASE_PUBLISHABLE_KEY.';
      console.warn('⚠️ [Road Rescue - Supabase]:', initError);
    } else {
      // Create the Supabase client instance
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });

      console.log('%c⚡ Supabase Client Initialized', 'color: #3ecf8e; font-weight: bold; font-size: 13px;');
      console.log('Project URL: ' + SUPABASE_URL);
      console.log('To test connection anytime, run in console: testSupabaseConnection()');
    }
  } catch (err) {
    initError = err.message || 'Unknown initialization error';
    console.error('❌ [Road Rescue - Supabase] Failed to initialize Supabase client:', err);
  }

  // ─────────────────────────────────────────────────────────────
  // 3. CONNECTION INITIALIZATION TEST
  // ─────────────────────────────────────────────────────────────
  /**
   * Tests the connection between the browser and your Supabase project.
   * Can be called programmatically or directly in browser DevTools Console.
   * @param {boolean} [showToast=true] - Whether to display a toast notification
   * @returns {Promise<{success: boolean, message: string, details: any}>}
   */
  function testConnection(showToast) {
    if (showToast === undefined) showToast = true;

    return new Promise(function (resolve) {
      if (!client) {
        var failMsg = 'Supabase client is not initialized: ' + (initError || 'Check configuration credentials.');
        console.error('❌ [Supabase Connection Test Failed]:', failMsg);
        if (showToast && window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Supabase Offline',
            message: failMsg,
            type: 'error',
            duration: 6000
          });
        }
        resolve({ success: false, message: failMsg, details: null });
        return;
      }

      console.log('%c🔍 Testing Supabase connection to ' + SUPABASE_URL + '...', 'color: #3b82f6;');

      // Verify reachability by querying the auth session endpoint
      client.auth.getSession().then(function (result) {
        if (result.error) {
          var authErrorMsg = 'Supabase responded with an error: ' + result.error.message;
          console.error('❌ [Supabase Connection Test Error]:', result.error);
          if (showToast && window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Supabase Test Failed',
              message: authErrorMsg,
              type: 'warning',
              duration: 6000
            });
          }
          resolve({ success: false, message: authErrorMsg, details: result.error });
        } else {
          var successMsg = 'Successfully connected to Supabase project (' + SUPABASE_URL + '). API is reachable and responding!';
          console.log('%c✅ [Supabase Connection Successful!]', 'color: #10b981; font-weight: bold; font-size: 13px;');
          console.log('Active session state:', result.data.session ? 'Logged In' : 'No active session (Guest / Anonymous)');

          if (showToast && window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Supabase Connected!',
              message: 'Connection verified with ' + SUPABASE_URL,
              type: 'success',
              duration: 5000
            });
          }
          resolve({ success: true, message: successMsg, details: result.data });
        }
      }).catch(function (networkErr) {
        var networkMsg = 'Network or fetch failure connecting to Supabase: ' + (networkErr.message || networkErr);
        console.error('❌ [Supabase Network Error]:', networkErr);
        if (showToast && window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Connection Error',
            message: networkMsg,
            type: 'error',
            duration: 6000
          });
        }
        resolve({ success: false, message: networkMsg, details: networkErr });
      });
    });
  }

  // ─────────────────────────────────────────────────────────────
  // 4. EXPORT TO APPLICATION NAMESPACE & WINDOW
  // ─────────────────────────────────────────────────────────────
  window.RoadRescue.supabase = {
    client: client,
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY,
    isInitialized: !!client,
    error: initError,
    testConnection: testConnection
  };

  // Convenient global aliases for developer console testing
  window.supabaseClient = client;
  window.testSupabaseConnection = testConnection;

})();
