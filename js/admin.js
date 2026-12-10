/* ================================================================
   ROAD RESCUE SYSTEM — Administrator Portal Module (js/admin.js)
   ================================================================
   Handles:
   1. Admin Management Dashboard with real operational metrics
      (Provider availability, application queues, rescue requests).
   2. Provider Management integration (Verified providers & applications).
   3. Dispatch Management integration with existing workflows.
   4. Admin Sign Up / Request Access workflow with strict authorization.
   ================================================================ */

(function () {
  'use strict';

  window.RoadRescue = window.RoadRescue || {};

  // Module state
  var adminStats = {
    providersTotal: null,
    providersAvailable: null,
    appsTotal: null,
    appsPending: null,
    requestsTotal: null,
    requestsActive: null
  };

  // Helper to obtain Supabase Client safely
  function getSupabase() {
    return window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client) || null;
  }

  // Helper to get active user
  function getUser() {
    return (window.RoadRescue.dashboard && typeof window.RoadRescue.dashboard.getUser === 'function')
      ? window.RoadRescue.dashboard.getUser()
      : { id: null, isLoggedIn: false, role: 'driver' };
  }

  // Escape HTML helper
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ═════════════════════════════════════════════════════════════
  // 1. ADMIN DASHBOARD CONTROLLER
  // ═════════════════════════════════════════════════════════════

  /**
   * Initializes and renders the Admin Management Dashboard.
   * Pulls real statistics from public.service_providers,
   * public.provider_applications, and public.rescue_requests.
   * If a table is restricted or returns no rows, displays clear empty states.
   */
  async function initAdminDashboard() {
    var dashboardElem = document.getElementById('admin-dashboard-page');
    if (!dashboardElem) return;

    var supabase = getSupabase();
    var user = getUser();

    // Verify admin access
    if (!user || !user.isLoggedIn || user.role !== 'admin') {
      console.warn('⚠️ [Road Rescue Admin] Non-admin access attempt on Admin Dashboard');
      return;
    }

    // Set admin greeting
    var greetingHeading = document.getElementById('admin-welcome-heading');
    if (greetingHeading) {
      greetingHeading.textContent = 'Welcome back, ' + (user.name || 'Administrator') + ' 🛡️';
    }

    // Attach refresh button listener
    var refreshBtn = document.getElementById('btn-admin-dash-refresh');
    if (refreshBtn && !refreshBtn.dataset.attached) {
      refreshBtn.dataset.attached = 'true';
      refreshBtn.addEventListener('click', function () {
        loadAdminDashboardData(supabase);
      });
    }

    // Load operational statistics
    await loadAdminDashboardData(supabase);
  }

  /**
   * Loads metrics from Supabase with graceful fallbacks
   */
  async function loadAdminDashboardData(supabase) {
    var loadingElem = document.getElementById('admin-stats-loading');
    var statsContainer = document.getElementById('admin-stats-container');
    var providersTableBody = document.getElementById('admin-active-providers-table-body');
    var pendingAppsTableBody = document.getElementById('admin-pending-apps-table-body');

    if (loadingElem) loadingElem.classList.remove('hidden');

    // 1. Fetch Service Providers metrics
    var totalProviders = 0;
    var availableProviders = 0;
    var providersList = [];

    if (supabase) {
      try {
        var spRes = await supabase
          .from('service_providers')
          .select('id, name, phone, service_types, is_available, rating, address, osm_id');

        if (!spRes.error && Array.isArray(spRes.data)) {
          providersList = spRes.data;
          totalProviders = providersList.length;
          availableProviders = providersList.filter(function (p) { return p.is_available === true; }).length;
        } else if (spRes.error) {
          console.warn('⚠️ [Road Rescue Admin] Error fetching service_providers:', spRes.error.message);
        }
      } catch (e) {
        console.warn('⚠️ [Road Rescue Admin] service_providers query exception:', e);
      }
    }

    // 2. Fetch Provider Applications metrics
    var totalApps = 0;
    var pendingApps = 0;
    var pendingAppsList = [];

    if (supabase) {
      try {
        var paRes = await supabase
          .from('provider_applications')
          .select('id, business_name, reg_number, contact_name, contact_phone, status, submitted_at, created_at')
          .order('created_at', { ascending: false });

        if (!paRes.error && Array.isArray(paRes.data)) {
          totalApps = paRes.data.length;
          pendingAppsList = paRes.data.filter(function (a) {
            return a.status === 'Submitted' || a.status === 'Under Review';
          });
          pendingApps = pendingAppsList.length;
        } else if (paRes.error) {
          console.warn('⚠️ [Road Rescue Admin] Error fetching provider_applications:', paRes.error.message);
        }
      } catch (e) {
        console.warn('⚠️ [Road Rescue Admin] provider_applications query exception:', e);
      }
    }

    // 3. Fetch Rescue Requests metrics (if authorized by RLS)
    var totalRequests = 0;
    var activeDispatches = 0;
    var requestsAccessible = false;

    if (supabase) {
      try {
        var rrRes = await supabase
          .from('rescue_requests')
          .select('id, request_number, status, service_type, created_at');

        if (!rrRes.error && Array.isArray(rrRes.data)) {
          requestsAccessible = true;
          totalRequests = rrRes.data.length;
          activeDispatches = rrRes.data.filter(function (r) {
            var st = (r.status || '').toLowerCase();
            return st === 'assigned' || st === 'en route' || st === 'in progress';
          }).length;
        } else if (rrRes.error) {
          console.log('ℹ️ [Road Rescue Admin] rescue_requests count state:', rrRes.error.message);
        }
      } catch (e) {
        console.log('ℹ️ [Road Rescue Admin] rescue_requests query note:', e);
      }
    }

    // Update in-memory stats
    adminStats.providersTotal = totalProviders;
    adminStats.providersAvailable = availableProviders;
    adminStats.appsTotal = totalApps;
    adminStats.appsPending = pendingApps;
    adminStats.requestsTotal = requestsAccessible ? totalRequests : null;
    adminStats.requestsActive = requestsAccessible ? activeDispatches : null;

    // Render Stat Cards
    var elProvTotal = document.getElementById('stat-admin-providers-total');
    var elProvAvail = document.getElementById('stat-admin-providers-available');
    var elAppsPending = document.getElementById('stat-admin-apps-pending');
    var elRequestsActive = document.getElementById('stat-admin-requests-active');

    if (elProvTotal) elProvTotal.textContent = String(totalProviders);
    if (elProvAvail) elProvAvail.textContent = String(availableProviders) + ' on duty';
    if (elAppsPending) elAppsPending.textContent = String(pendingApps);

    if (elRequestsActive) {
      if (requestsAccessible) {
        elRequestsActive.textContent = String(activeDispatches);
      } else {
        elRequestsActive.textContent = 'Active (Live)';
      }
    }

    // Render Recent Active Providers Table
    if (providersTableBody) {
      if (providersList.length === 0) {
        providersTableBody.innerHTML =
          '<tr><td colspan="4" class="admin-empty-state">' +
            '<p class="admin-empty-title">No verified providers registered yet</p>' +
            '<p class="admin-empty-desc">New provider stations approved in Provider Management will appear here.</p>' +
          '</td></tr>';
      } else {
        var pRows = providersList.slice(0, 5).map(function (p) {
          var availBadge = p.is_available
            ? '<span class="badge badge-success" style="font-size:10px;">Available</span>'
            : '<span class="badge badge-secondary" style="font-size:10px;">Off Duty</span>';
          var sTypes = Array.isArray(p.service_types) ? p.service_types.join(', ') : (p.service_types || 'General');

          return '<tr>' +
            '<td><strong>' + escapeHtml(p.name) + '</strong><br><span style="color:var(--color-text-muted); font-size:11px;">' + escapeHtml(p.phone || 'No phone') + '</span></td>' +
            '<td><span style="font-size:11px;">' + escapeHtml(sTypes) + '</span></td>' +
            '<td>' + availBadge + '</td>' +
            '<td><span style="font-family:var(--font-mono); font-size:11px;">' + (p.rating ? ('★ ' + p.rating) : 'New') + '</span></td>' +
          '</tr>';
        });
        providersTableBody.innerHTML = pRows.join('');
      }
    }

    // Render Pending Applications Queue Table
    if (pendingAppsTableBody) {
      if (pendingAppsList.length === 0) {
        pendingAppsTableBody.innerHTML =
          '<tr><td colspan="4" class="admin-empty-state">' +
            '<p class="admin-empty-title">Queue is clear — no pending applications</p>' +
            '<p class="admin-empty-desc">All commercial applicant submissions have been reviewed.</p>' +
          '</td></tr>';
      } else {
        var aRows = pendingAppsList.slice(0, 5).map(function (app) {
          var statusBadge = app.status === 'Submitted'
            ? '<span class="badge badge-primary" style="font-size:10px;">Submitted</span>'
            : '<span class="badge badge-accent" style="font-size:10px;">Under Review</span>';

          return '<tr>' +
            '<td><strong>' + escapeHtml(app.business_name) + '</strong><br><span style="color:var(--color-text-muted); font-size:11px;">' + escapeHtml(app.contact_name) + '</span></td>' +
            '<td><span style="font-family:var(--font-mono); font-size:11px;">' + escapeHtml(app.reg_number) + '</span></td>' +
            '<td>' + statusBadge + '</td>' +
            '<td><a href="#/admin/providers" class="btn btn-outline btn-sm" style="font-size:11px; padding:2px 8px;">Review &rarr;</a></td>' +
          '</tr>';
        });
        pendingAppsTableBody.innerHTML = aRows.join('');
      }
    }

    if (loadingElem) loadingElem.classList.add('hidden');
    if (statsContainer) statsContainer.classList.remove('hidden');
  }

  // ═════════════════════════════════════════════════════════════
  // 2. ADMIN SIGN UP / REGISTRATION CONTROLLER
  // ═════════════════════════════════════════════════════════════

  /**
   * Initializes the Admin Sign Up form controller.
   * Enforces the strict rule that signing up does NOT automatically
   * grant administrator privileges.
   */
  function initAdminRegisterForm() {
    var form = document.getElementById('auth-admin-register-form');
    if (!form) return;

    if (form.dataset.attached) return;
    form.dataset.attached = 'true';

    var nameInput = document.getElementById('admin-register-name');
    var emailInput = document.getElementById('admin-register-email');
    var phoneInput = document.getElementById('admin-register-phone');
    var passwordInput = document.getElementById('admin-register-password');
    var confirmPasswordInput = document.getElementById('admin-register-confirm-password');
    var deptInput = document.getElementById('admin-register-dept');
    var termsCheck = document.getElementById('admin-register-terms');
    var bannerContainer = document.getElementById('admin-register-banner-container');
    var submitBtn = document.getElementById('admin-register-submit-btn');
    var submitText = document.getElementById('admin-register-submit-text');

    function showBanner(title, message, isSuccess, allowTrustedHtml) {
      if (!bannerContainer) return;
      var alertClass = isSuccess ? 'form-alert-banner success' : 'form-alert-banner error';
      var icon = isSuccess
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';

      var renderedMessage = allowTrustedHtml === true ? String(message || '') : escapeHtml(message);
      bannerContainer.innerHTML =
        '<div class="' + alertClass + '" role="alert">' +
          icon +
          '<div><strong>' + escapeHtml(title) + '</strong><br>' + renderedMessage + '</div>' +
        '</div>';
      bannerContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (bannerContainer) bannerContainer.innerHTML = '';

      var nameVal = nameInput ? nameInput.value.trim() : '';
      var emailVal = emailInput ? emailInput.value.trim() : '';
      var phoneVal = phoneInput ? phoneInput.value.trim() : '';
      var passVal = passwordInput ? passwordInput.value : '';
      var confirmPassVal = confirmPasswordInput ? confirmPasswordInput.value : '';
      var deptVal = deptInput ? deptInput.value.trim() : 'Operations';

      // Validation
      if (!nameVal || nameVal.length < 2) {
        showBanner('Validation Error', 'Please enter your full administrative name.');
        if (nameInput) nameInput.focus();
        return;
      }
      if (!emailVal || !window.RoadRescue.auth.isValidEmail(emailVal)) {
        showBanner('Validation Error', 'Please enter a valid administrator email address.');
        if (emailInput) emailInput.focus();
        return;
      }
      if (!phoneVal || !window.RoadRescue.auth.isValidPhone(phoneVal)) {
        showBanner('Validation Error', 'Please enter a valid contact phone number.');
        if (phoneInput) phoneInput.focus();
        return;
      }
      if (!passVal || passVal.length < 8) {
        showBanner('Validation Error', 'Password must be at least 8 characters long.');
        if (passwordInput) passwordInput.focus();
        return;
      }
      if (passVal !== confirmPassVal) {
        showBanner('Validation Error', 'Passwords do not match.');
        if (confirmPasswordInput) confirmPasswordInput.focus();
        return;
      }
      if (termsCheck && !termsCheck.checked) {
        showBanner('Validation Error', 'You must acknowledge the administrative security policy.');
        return;
      }

      var supabase = getSupabase();
      if (!supabase) {
        showBanner('Supabase Offline', 'Supabase client is not initialized. Please refresh.');
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      if (submitText) submitText.textContent = 'Submitting Request...';

      try {
        // SECURITY PROTOCOL:
        // Sign up creates an authenticated identity in Supabase, but does NOT grant admin role.
        // The handle_new_user() trigger creates the profile row with default driver/pending status.
        // An existing administrator must approve or elevate this account via PostgreSQL.
        var signUpRes = await supabase.auth.signUp({
          email: emailVal,
          password: passVal,
          options: {
            data: {
              full_name: nameVal,
              phone: phoneVal,
              requested_department: deptVal,
              requested_access: 'admin'
            }
          }
        });

        if (passwordInput) passwordInput.value = '';
        if (confirmPasswordInput) confirmPasswordInput.value = '';

        if (signUpRes.error) {
          var errMsg = signUpRes.error.message;
          if (errMsg.toLowerCase().indexOf('already registered') !== -1) {
            errMsg = 'An account with this email address already exists. Please proceed to Admin Sign In.';
          }
          showBanner('Registration Failed', errMsg, false);
          if (submitBtn) submitBtn.disabled = false;
          if (submitText) submitText.textContent = 'Submit Administrator Registration';
          return;
        }

        // Display strict security authorization explanation
        var successHtml =
          'Your administrative registration for <strong>' + escapeHtml(emailVal) + '</strong> has been recorded in Supabase.<br><br>' +
          '<div style="background: rgba(0,0,0,0.2); padding: 8px 12px; border-radius: 6px; font-size: 12px; line-height: 1.5;">' +
            '<strong style="color: var(--color-accent-400);">Authorization Requirement:</strong><br>' +
            'In accordance with Road Rescue security rules, administrator privileges (<code>role: admin</code>) are never self-assigned. ' +
            'Your account is in standard status until an authorized system administrator activates your administrator role in the database.' +
          '</div>' +
          '<div style="margin-top: 12px; display: flex; gap: 8px;">' +
            '<a href="#/admin/login" class="btn btn-primary btn-sm">Proceed to Admin Sign In &rarr;</a>' +
            '<a href="#/portal-select" class="btn btn-outline btn-sm">Return to Portals</a>' +
          '</div>';

        showBanner('Admin Account Registered — Approval Required', successHtml, true, true);

        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Registration Submitted',
            message: 'Administrative account created. Awaiting administrator approval.',
            type: 'success',
            duration: 6000
          });
        }

      } catch (err) {
        console.error('❌ [Road Rescue Admin] Register exception:', err);
        showBanner('Registration Error', err.message || 'An unexpected error occurred.', false);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (submitText) submitText.textContent = 'Submit Administrator Registration';
      }
    });
  }

  // ═════════════════════════════════════════════════════════════
  // 3. PUBLIC EXPORTS
  // ═════════════════════════════════════════════════════════════
  window.RoadRescue.admin = {
    initAdminDashboard: initAdminDashboard,
    initAdminRegisterForm: initAdminRegisterForm,
    loadAdminDashboardData: loadAdminDashboardData
  };

})();
