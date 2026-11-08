/* ================================================================
   ROAD RESCUE SYSTEM — Provider Application & Admin Review Module
   ================================================================
   Handles:
   1. Authenticated provider onboarding application submission.
   2. Real-time application status tracking & rejection feedback.
   3. Single active application constraint enforcement in the UI.
   4. Interactive Leaflet operating base coordinate picker & GPS.
   5. Administrator application review console powered exclusively
      by database SECURITY DEFINER RPCs:
      - admin_set_application_under_review
      - admin_approve_provider_application
      - admin_reject_provider_application
   ================================================================ */

(function () {
  'use strict';

  window.RoadRescue = window.RoadRescue || {};

  // ── Module State ─────────────────────────────────────────────
  var providerMap = null;
  var providerMarker = null;
  var selectedCoords = { latitude: null, longitude: null };
  var activeGeocodeSeq = 0;
  var adminApplicationsList = [];
  var currentAdminFilter = 'all'; // 'all' | 'Submitted' | 'Under Review' | 'Approved' | 'Rejected'
  var activeAppForAction = null;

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

  // HTML escaping utility
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Format date helper
  function formatDate(isoString) {
    if (!isoString) return '—';
    try {
      var d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return isoString;
    }
  }

  // ── Reverse Geocoding (OpenStreetMap Nominatim) ──────────────
  async function reverseGeocode(lat, lon) {
    var url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + encodeURIComponent(lat) + '&lon=' + encodeURIComponent(lon);
    try {
      var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 8000) : null;
      var res = await fetch(url, { signal: controller ? controller.signal : undefined });
      if (timeoutId) clearTimeout(timeoutId);
      if (!res.ok) return null;
      var data = await res.json();
      return (data && data.display_name) ? data.display_name.trim() : null;
    } catch (err) {
      return null;
    }
  }

  // ═════════════════════════════════════════════════════════════
  // PART 1: PROVIDER APPLICATION FORM (APPLICANT VIEW)
  // ═════════════════════════════════════════════════════════════

  /**
   * Initialize or refresh the Provider Apply page.
   */
  async function initProviderApplyPage() {
    var guestContainer = document.getElementById('provider-guest-container');
    var statusContainer = document.getElementById('provider-status-container');
    var formContainer = document.getElementById('provider-form-container');
    var loadingElem = document.getElementById('provider-apply-loading');

    if (loadingElem) loadingElem.classList.remove('hidden');
    if (guestContainer) guestContainer.classList.add('hidden');
    if (statusContainer) statusContainer.classList.add('hidden');
    if (formContainer) formContainer.classList.add('hidden');

    var user = getUser();
    var supabase = getSupabase();

    // Check session asynchronously if in-memory user isn't populated
    if (!user || !user.isLoggedIn) {
      if (supabase && supabase.auth) {
        try {
          var sessionRes = await supabase.auth.getSession();
          if (sessionRes && sessionRes.data && sessionRes.data.session && sessionRes.data.session.user) {
            if (window.RoadRescue.auth && typeof window.RoadRescue.auth.verifyAndSyncProfile === 'function') {
              var syncedUser = await window.RoadRescue.auth.verifyAndSyncProfile(sessionRes.data.session.user);
              if (syncedUser) {
                user = syncedUser;
              }
            }
          }
        } catch (e) {}
      }
    }

    if (loadingElem) loadingElem.classList.add('hidden');

    // 1. Not Authenticated: Show friendly guest prompt
    if (!user || !user.isLoggedIn) {
      if (guestContainer) guestContainer.classList.remove('hidden');
      return;
    }

    // 2. Authenticated: Query existing applications for the calling user
    try {
      if (loadingElem) loadingElem.classList.remove('hidden');
      var appQuery = supabase
        .from('provider_applications')
        .select('*');

      if (user && user.id) {
        appQuery = appQuery.eq('applicant_id', user.id);
      }
      var appRes = await appQuery.order('created_at', { ascending: false });

      if (loadingElem) loadingElem.classList.add('hidden');

      if (appRes && appRes.error) {
        console.warn('⚠️ [Road Rescue Provider] Error fetching existing applications:', appRes.error.message);
      }

      var rawApps = (appRes && appRes.data) || [];
      // Safety filter to guarantee only the calling user's applications are checked
      var applications = (user && user.id)
        ? rawApps.filter(function (a) { return a.applicant_id === user.id; })
        : rawApps;

      var activeApp = applications.find(function (a) {
        return a.status === 'Submitted' || a.status === 'Under Review';
      });
      var approvedApp = applications.find(function (a) {
        return a.status === 'Approved';
      });
      var latestRejectedApp = (!activeApp && !approvedApp && applications.length > 0 && applications[0].status === 'Rejected')
        ? applications[0]
        : null;

      // Case A: User has an active application (Submitted or Under Review)
      if (activeApp) {
        renderApplicationStatusCard(activeApp);
        if (statusContainer) statusContainer.classList.remove('hidden');
        return;
      }

      // Case B: User already has an approved provider application
      if (approvedApp) {
        renderApprovedProviderCard(approvedApp);
        if (statusContainer) statusContainer.classList.remove('hidden');
        return;
      }

      // Case C: Previous application was rejected (allow resubmission)
      if (latestRejectedApp) {
        renderRejectionFeedback(latestRejectedApp);
        if (statusContainer) statusContainer.classList.remove('hidden');
        // Also show form prefilled with rejected details so applicant can fix and resubmit
        setupApplicationForm(latestRejectedApp);
        if (formContainer) formContainer.classList.remove('hidden');
        initProviderMap();
        return;
      }

      // Case D: Clean state — No applications yet
      setupApplicationForm(null);
      if (formContainer) formContainer.classList.remove('hidden');
      initProviderMap();

    } catch (err) {
      if (loadingElem) loadingElem.classList.add('hidden');
      console.error('❌ [Road Rescue Provider] Exception loading application state:', err);
      setupApplicationForm(null);
      if (formContainer) formContainer.classList.remove('hidden');
      initProviderMap();
    }
  }

  /**
   * Render active application status card (Submitted / Under Review)
   */
  function renderApplicationStatusCard(app) {
    var statusContainer = document.getElementById('provider-status-container');
    if (!statusContainer) return;

    var isUnderReview = app.status === 'Under Review';
    var statusBadgeClass = isUnderReview ? 'badge-primary' : 'badge-accent';
    var statusTitle = isUnderReview ? 'Application Under Active Review' : 'Application Submitted — Pending Review';
    var statusIconColor = isUnderReview ? 'var(--color-primary-400)' : 'var(--color-accent-400)';

    var servicesBadges = (app.service_types || []).map(function (s) {
      return '<span class="provider-tag" style="display:inline-block; margin:2px 4px; padding:3px 8px; border-radius:12px; background:rgba(59,130,246,0.12); color:var(--color-primary-300); font-size:11px; font-weight:600; text-transform:capitalize;">' + escapeHtml(s) + '</span>';
    }).join('');

    statusContainer.innerHTML =
      '<div class="card card-elevated" style="max-width: 720px; margin: 0 auto; padding: var(--space-8);">' +
        '<div style="display: flex; align-items: flex-start; justify-content: space-between; gap: var(--space-4); margin-bottom: var(--space-6); flex-wrap: wrap;">' +
          '<div>' +
            '<span class="badge ' + statusBadgeClass + ' mb-2">' + escapeHtml(app.status) + '</span>' +
            '<h2 style="font-size: var(--text-2xl); font-weight: 700; color: var(--color-text-primary); margin: 0;">' + escapeHtml(statusTitle) + '</h2>' +
            '<p style="font-size: var(--text-sm); color: var(--color-text-muted); margin-top: var(--space-1);">Submitted on ' + formatDate(app.created_at) + '</p>' +
          '</div>' +
          '<div style="width: 48px; height: 48px; border-radius: var(--radius-full); background: rgba(255,255,255,0.05); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="' + statusIconColor + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' +
          '</div>' +
        '</div>' +

        '<div class="form-alert-banner ' + (isUnderReview ? 'info' : 'warning') + ' mb-6">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; margin-top:2px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>' +
          '<div style="font-size: var(--text-sm); line-height: 1.5;">' +
            '<strong>Active Application In Progress:</strong><br>' +
            'Your application for <strong>' + escapeHtml(app.business_name) + '</strong> is registered in the secure onboarding queue. ' +
            'An administrator will verify your commercial business license (<code>' + escapeHtml(app.business_registration_number) + '</code>) and operating credentials. ' +
            'To prevent duplicate entries, only one active application is permitted at a time.' +
          '</div>' +
        '</div>' +

        '<div class="card card-solid mb-6" style="padding: var(--space-5);">' +
          '<h4 style="font-size: var(--text-base); font-weight: 600; margin-bottom: var(--space-4); color: var(--color-text-primary);">Application Summary</h4>' +
          '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--space-4); font-size: var(--text-sm);">' +
            '<div><span style="color: var(--color-text-muted); display:block; font-size:12px;">Business Name</span><strong style="color:var(--color-text-primary);">' + escapeHtml(app.business_name) + '</strong></div>' +
            '<div><span style="color: var(--color-text-muted); display:block; font-size:12px;">License / Reg #</span><code style="color:var(--color-accent-400); font-weight:600;">' + escapeHtml(app.business_registration_number) + '</code></div>' +
            '<div><span style="color: var(--color-text-muted); display:block; font-size:12px;">Contact Person</span><span style="color:var(--color-text-primary);">' + escapeHtml(app.contact_name) + ' (' + escapeHtml(app.contact_phone) + ')</span></div>' +
            '<div><span style="color: var(--color-text-muted); display:block; font-size:12px;">Contact Email</span><span style="color:var(--color-text-primary);">' + escapeHtml(app.contact_email) + '</span></div>' +
            '<div><span style="color: var(--color-text-muted); display:block; font-size:12px;">Operating Hours</span><span style="color:var(--color-text-primary);">' + escapeHtml(app.operating_hours || '24/7') + '</span></div>' +
            '<div><span style="color: var(--color-text-muted); display:block; font-size:12px;">Base Coordinates</span><span style="color:var(--color-primary-400); font-family:monospace;">' + Number(app.latitude).toFixed(4) + '°, ' + Number(app.longitude).toFixed(4) + '°</span></div>' +
          '</div>' +
          '<div style="margin-top: var(--space-4); padding-top: var(--space-3); border-top: 1px solid var(--color-border-default);">' +
            '<span style="color: var(--color-text-muted); display:block; font-size:12px; margin-bottom: var(--space-1);">Operating Base Address</span>' +
            '<span style="color:var(--color-text-primary);">' + escapeHtml(app.operating_address) + '</span>' +
          '</div>' +
          '<div style="margin-top: var(--space-3);">' +
            '<span style="color: var(--color-text-muted); display:block; font-size:12px; margin-bottom: var(--space-1);">Offered Service Types</span>' +
            '<div>' + servicesBadges + '</div>' +
          '</div>' +
        '</div>' +

        '<div style="display: flex; justify-content: flex-end; gap: var(--space-3);">' +
          '<button class="btn btn-outline" id="btn-refresh-provider-status">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>' +
            'Check Latest Status' +
          '</button>' +
        '</div>' +
      '</div>';

    var refreshBtn = document.getElementById('btn-refresh-provider-status');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        initProviderApplyPage();
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({ title: 'Status Refreshed', message: 'Checked latest application status from Supabase.', type: 'info', duration: 3000 });
        }
      });
    }
  }

  /**
   * Render approved provider card
   */
  function renderApprovedProviderCard(app) {
    var statusContainer = document.getElementById('provider-status-container');
    if (!statusContainer) return;

    statusContainer.innerHTML =
      '<div class="card card-elevated" style="max-width: 720px; margin: 0 auto; padding: var(--space-8); border-color: rgba(34,197,94,0.35);">' +
        '<div style="text-align: center; margin-bottom: var(--space-6);">' +
          '<div style="width: 64px; height: 64px; border-radius: var(--radius-full); background: rgba(34,197,94,0.15); display: inline-flex; align-items: center; justify-content: center; margin-bottom: var(--space-4);">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--color-success-400)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' +
          '</div>' +
          '<div class="badge badge-success mb-2">Verified Service Provider</div>' +
          '<h2 style="font-size: var(--text-2xl); font-weight: 700; color: var(--color-text-primary); margin: 0;">' + escapeHtml(app.business_name) + '</h2>' +
          '<p style="font-size: var(--text-sm); color: var(--color-text-muted); margin-top: var(--space-2);">' +
            'Approved on ' + formatDate(app.reviewed_at || app.updated_at) +
          '</p>' +
        '</div>' +

        '<div class="form-alert-banner success mb-6">' +
          '<div style="font-size: var(--text-sm); line-height: 1.5;">' +
            '<strong>Congratulations!</strong> Your provider application has been approved. Your workshop and rescue units are registered in <code>public.service_providers</code> and discoverable on the driver rescue map.' +
          '</div>' +
        '</div>' +

        '<div class="card card-solid mb-6" style="padding: var(--space-4); font-size: var(--text-sm);">' +
          '<div style="display: flex; justify-content: space-between; margin-bottom: var(--space-2);">' +
            '<span style="color: var(--color-text-muted);">Commercial License:</span>' +
            '<code>' + escapeHtml(app.business_registration_number) + '</code>' +
          '</div>' +
          '<div style="display: flex; justify-content: space-between; margin-bottom: var(--space-2);">' +
            '<span style="color: var(--color-text-muted);">Operating Base:</span>' +
            '<span>' + escapeHtml(app.operating_address) + '</span>' +
          '</div>' +
          '<div style="display: flex; justify-content: space-between;">' +
            '<span style="color: var(--color-text-muted);">Emergency Hours:</span>' +
            '<span>' + escapeHtml(app.operating_hours || '24/7') + '</span>' +
          '</div>' +
        '</div>' +

        '<div style="display: flex; justify-content: center; gap: var(--space-4);">' +
          '<a href="#/request" class="btn btn-primary">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' +
            'View Nearby Map & Discovery' +
          '</a>' +
          '<a href="#/dashboard" class="btn btn-outline">Driver Dashboard</a>' +
        '</div>' +
      '</div>';
  }

  /**
   * Render rejection feedback banner for previous rejected application
   */
  function renderRejectionFeedback(app) {
    var statusContainer = document.getElementById('provider-status-container');
    if (!statusContainer) return;

    statusContainer.innerHTML =
      '<div class="card card-elevated mb-8" style="max-width: 720px; margin: 0 auto; padding: var(--space-6); border-color: rgba(239,68,68,0.4);">' +
        '<div style="display: flex; align-items: flex-start; gap: var(--space-4);">' +
          '<div style="width: 44px; height: 44px; border-radius: var(--radius-full); background: rgba(239,68,68,0.15); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--color-danger-400)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>' +
          '</div>' +
          '<div style="flex: 1;">' +
            '<div style="display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-1);">' +
              '<span class="badge badge-danger">Application Rejected</span>' +
              '<span style="font-size: var(--text-xs); color: var(--color-text-muted);">' + formatDate(app.reviewed_at || app.updated_at) + '</span>' +
            '</div>' +
            '<h3 style="font-size: var(--text-lg); font-weight: 600; color: var(--color-text-primary); margin: 0 0 var(--space-2) 0;">' +
              'Prior Application for "' + escapeHtml(app.business_name) + '" was not approved' +
            '</h3>' +
            '<div class="form-alert-banner error mb-3" style="margin-top: var(--space-2);">' +
              '<div>' +
                '<strong>Reason for Rejection:</strong><br>' +
                escapeHtml(app.rejection_reason || 'License credentials or coordinates could not be verified.') +
              '</div>' +
            '</div>' +
            '<p style="font-size: var(--text-sm); color: var(--color-text-secondary); margin: 0;">' +
              'You can review the feedback above, make necessary corrections, and submit a new application below.' +
            '</p>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /**
   * Parse query parameters from hash URL (e.g. #/provider-apply?claim_osm=node/123&claim_name=ABC)
   */
  function getApplyHashParams() {
    var hash = window.location.hash || '';
    var qIdx = hash.indexOf('?');
    if (qIdx === -1) return {};
    var queryStr = hash.slice(qIdx + 1);
    var params = {};
    queryStr.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv[0]) {
        params[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
      }
    });
    return params;
  }

  /**
   * Set up form fields and listeners (optionally prefilling from previous rejected record or OSM claim)
   */
  function setupApplicationForm(prevApp) {
    var form = document.getElementById('provider-application-form');
    if (!form) return;

    var businessNameInput = document.getElementById('provider-business-name');
    var regNumberInput = document.getElementById('provider-reg-number');
    var contactNameInput = document.getElementById('provider-contact-name');
    var contactPhoneInput = document.getElementById('provider-contact-phone');
    var contactEmailInput = document.getElementById('provider-contact-email');
    var operatingHoursInput = document.getElementById('provider-operating-hours');
    var addressInput = document.getElementById('provider-operating-address');
    var latInput = document.getElementById('provider-lat-input');
    var lngInput = document.getElementById('provider-lng-input');

    var user = getUser();

    // Handle OSM claim parameters from URL or previous application
    var hashParams = getApplyHashParams();
    var claimOsm = hashParams.claim_osm || (prevApp && prevApp.osm_id) || '';
    var claimName = hashParams.claim_name || '';

    var osmIdInput = document.getElementById('provider-osm-id');
    if (osmIdInput) {
      osmIdInput.value = claimOsm;
    }

    var claimBanner = document.getElementById('provider-claim-osm-banner');
    if (claimOsm && claimBanner) {
      claimBanner.classList.remove('hidden');
      claimBanner.innerHTML =
        '<div style="display:flex; align-items:center; gap:8px;">' +
          '<span style="font-size:18px;">📍</span>' +
          '<div>' +
            '<strong>Claiming OpenStreetMap Listing:</strong> <code style="color:var(--color-primary-400); font-weight:700;">' + escapeHtml(claimOsm) + '</code>' +
            (claimName ? (' — <em>' + escapeHtml(claimName) + '</em>') : '') +
            '<div style="font-size:11px; color:var(--color-text-muted); margin-top:2px;">Upon administrative approval, this listing will be linked to your verified Road Rescue partner dispatch account.</div>' +
          '</div>' +
        '</div>';
    } else if (claimBanner) {
      claimBanner.classList.add('hidden');
      claimBanner.innerHTML = '';
    }

    // Prefill defaults
    if (prevApp) {
      if (businessNameInput) businessNameInput.value = prevApp.business_name || '';
      if (regNumberInput) regNumberInput.value = prevApp.business_registration_number || '';
      if (contactNameInput) contactNameInput.value = prevApp.contact_name || '';
      if (contactPhoneInput) contactPhoneInput.value = prevApp.contact_phone || '';
      if (contactEmailInput) contactEmailInput.value = prevApp.contact_email || '';
      if (operatingHoursInput) operatingHoursInput.value = prevApp.operating_hours || '24/7';
      if (addressInput) addressInput.value = prevApp.operating_address || '';
      if (prevApp.latitude && prevApp.longitude) {
        selectedCoords.latitude = parseFloat(prevApp.latitude);
        selectedCoords.longitude = parseFloat(prevApp.longitude);
        if (latInput) latInput.value = selectedCoords.latitude;
        if (lngInput) lngInput.value = selectedCoords.longitude;
      }
      // Check service types
      if (prevApp.service_types && Array.isArray(prevApp.service_types)) {
        document.querySelectorAll('input[name="provider-service-type"]').forEach(function (chk) {
          chk.checked = prevApp.service_types.indexOf(chk.value) !== -1;
        });
      }
    } else {
      // Default from current profile or OSM claim if available
      if (claimName && businessNameInput && !businessNameInput.value) businessNameInput.value = claimName;
      if (contactNameInput && !contactNameInput.value && user.name) contactNameInput.value = user.name;
      if (contactEmailInput && !contactEmailInput.value && user.email) contactEmailInput.value = user.email;
      if (contactPhoneInput && !contactPhoneInput.value && user.phone) contactPhoneInput.value = user.phone;
      if (operatingHoursInput && !operatingHoursInput.value) operatingHoursInput.value = '24/7';
    }

    // Attach submission event listener once
    if (!form.dataset.attached) {
      form.dataset.attached = 'true';
      form.addEventListener('submit', handleProviderFormSubmit);
    }
  }

  /**
   * Initialize Leaflet map for Provider Location Picker
   */
  function initProviderMap() {
    var mapContainer = document.getElementById('provider-location-map');
    if (!mapContainer || typeof L === 'undefined') return;

    // Small delay to ensure container visibility in tab/fade transition
    setTimeout(function () {
      if (!providerMap) {
        if (mapContainer._leaflet_id) {
          delete mapContainer._leaflet_id;
        }

        var defaultCenter = [20.5937, 78.9629]; // Default India view
        var defaultZoom = 5;

        if (selectedCoords.latitude && selectedCoords.longitude) {
          defaultCenter = [selectedCoords.latitude, selectedCoords.longitude];
          defaultZoom = 15;
        }

        var osmTileLayer = L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, Tiles by <a href="https://www.hotosm.org/" target="_blank" rel="noopener">HOT</a>'
        });

        providerMap = L.map('provider-location-map', {
          center: defaultCenter,
          zoom: defaultZoom,
          layers: [osmTileLayer],
          scrollWheelZoom: false
        });

        // Click to place/move marker
        providerMap.on('click', function (e) {
          setProviderCoordinates(e.latlng.lat, e.latlng.lng, false, true);
        });

        // Set initial marker if coordinates are present
        if (selectedCoords.latitude && selectedCoords.longitude) {
          setProviderCoordinates(selectedCoords.latitude, selectedCoords.longitude, true, false);
        }
      } else {
        providerMap.invalidateSize();
        if (selectedCoords.latitude && selectedCoords.longitude) {
          providerMap.setView([selectedCoords.latitude, selectedCoords.longitude], 15);
        }
      }
    }, 120);

    // Attach GPS detection button listener
    var detectGpsBtn = document.getElementById('btn-provider-detect-location');
    if (detectGpsBtn && !detectGpsBtn.dataset.attached) {
      detectGpsBtn.dataset.attached = 'true';
      detectGpsBtn.addEventListener('click', handleDetectProviderLocation);
    }

    // Attach manual coordinate change listeners
    var latInput = document.getElementById('provider-lat-input');
    var lngInput = document.getElementById('provider-lng-input');
    function onManualCoordChange() {
      var latVal = parseFloat(latInput ? latInput.value : '');
      var lngVal = parseFloat(lngInput ? lngInput.value : '');
      if (!isNaN(latVal) && !isNaN(lngVal) && latVal >= -90 && latVal <= 90 && lngVal >= -180 && lngVal <= 180) {
        setProviderCoordinates(latVal, lngVal, true, false);
      }
    }
    if (latInput && !latInput.dataset.attached) {
      latInput.dataset.attached = 'true';
      latInput.addEventListener('change', onManualCoordChange);
    }
    if (lngInput && !lngInput.dataset.attached) {
      lngInput.dataset.attached = 'true';
      lngInput.addEventListener('change', onManualCoordChange);
    }
  }

  /**
   * Set provider coordinates and update map marker
   */
  function setProviderCoordinates(lat, lng, panTo, doReverseGeocode) {
    var latNum = parseFloat(Number(lat).toFixed(6));
    var lngNum = parseFloat(Number(lng).toFixed(6));

    if (isNaN(latNum) || isNaN(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
      return;
    }

    selectedCoords.latitude = latNum;
    selectedCoords.longitude = lngNum;

    var latInput = document.getElementById('provider-lat-input');
    var lngInput = document.getElementById('provider-lng-input');
    if (latInput) latInput.value = latNum;
    if (lngInput) lngInput.value = lngNum;

    var hintElem = document.getElementById('provider-coords-hint');
    if (hintElem) {
      hintElem.innerHTML = '<span style="color:var(--color-success-400); font-weight:600;">✓ Base Coordinates Set:</span> Lat ' + latNum + ', Lng ' + lngNum;
    }

    if (providerMap) {
      if (!providerMarker) {
        providerMarker = L.marker([latNum, lngNum], { draggable: true }).addTo(providerMap);
        providerMarker.on('dragend', function (e) {
          var pos = e.target.getLatLng();
          setProviderCoordinates(pos.lat, pos.lng, false, true);
        });
      } else {
        providerMarker.setLatLng([latNum, lngNum]);
        if (!providerMap.hasLayer(providerMarker)) {
          providerMarker.addTo(providerMap);
        }
      }

      if (panTo) {
        providerMap.setView([latNum, lngNum], 15, { animate: true });
      }
    }

    // Reverse geocode if requested and address input is empty
    if (doReverseGeocode) {
      activeGeocodeSeq++;
      var thisSeq = activeGeocodeSeq;
      var addressInput = document.getElementById('provider-operating-address');
      if (addressInput && !addressInput.value) {
        addressInput.placeholder = 'Resolving address from map pin...';
      }

      reverseGeocode(latNum, lngNum).then(function (addr) {
        if (thisSeq !== activeGeocodeSeq) return;
        if (addr && addressInput && !addressInput.value) {
          addressInput.value = addr;
        }
      });
    }
  }

  /**
   * Browser Geolocation detector for provider base
   */
  function handleDetectProviderLocation() {
    var btn = document.getElementById('btn-provider-detect-location');
    var btnText = document.getElementById('btn-provider-detect-text');
    var originalText = btnText ? btnText.textContent : 'Detect Location';

    if (!navigator.geolocation) {
      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({ title: 'GPS Unavailable', message: 'Geolocation is not supported by your browser.', type: 'error' });
      }
      return;
    }

    if (btn) btn.disabled = true;
    if (btnText) btnText.textContent = 'Locating GPS...';

    navigator.geolocation.getCurrentPosition(
      function (pos) {
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = originalText;
        setProviderCoordinates(pos.coords.latitude, pos.coords.longitude, true, true);
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Base Location Detected',
            message: 'Coordinates successfully set from device GPS.',
            type: 'success',
            duration: 3500
          });
        }
      },
      function (err) {
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = originalText;
        var msg = 'Unable to detect GPS position. Please pin your workshop on the map below.';
        if (err.code === 1) msg = 'Location access was denied. Please select your base on the map.';
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({ title: 'GPS Notice', message: msg, type: 'warning', duration: 4000 });
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  /**
   * Form submission handler for provider application
   */
  async function handleProviderFormSubmit(e) {
    e.preventDefault();

    var alertElem = document.getElementById('provider-app-alert');
    var submitBtn = document.getElementById('btn-submit-provider-app');
    var submitText = document.getElementById('btn-submit-provider-text');

    if (alertElem) {
      alertElem.classList.add('hidden');
      alertElem.innerHTML = '';
    }

    var user = getUser();
    if (!user || !user.isLoggedIn) {
      showAlert('Sign In Required', 'You must sign in before submitting a provider application.', 'error');
      return;
    }

    var businessName = (document.getElementById('provider-business-name').value || '').trim();
    var regNumber = (document.getElementById('provider-reg-number').value || '').trim();
    var contactName = (document.getElementById('provider-contact-name').value || '').trim();
    var contactPhone = (document.getElementById('provider-contact-phone').value || '').trim();
    var contactEmail = (document.getElementById('provider-contact-email').value || '').trim();
    var operatingHours = (document.getElementById('provider-operating-hours').value || '').trim() || '24/7';
    var operatingAddress = (document.getElementById('provider-operating-address').value || '').trim();

    // Collect selected service types
    var serviceCheckboxes = document.querySelectorAll('input[name="provider-service-type"]:checked');
    var serviceTypes = [];
    serviceCheckboxes.forEach(function (chk) {
      serviceTypes.push(chk.value);
    });

    // ── Field Validations ──
    if (businessName.length < 2 || businessName.length > 150) {
      showAlert('Validation Error', 'Business Name must be between 2 and 150 characters.', 'error');
      return;
    }

    if (regNumber.length < 3 || regNumber.length > 60) {
      showAlert('Validation Error', 'Business Registration or License Number must be between 3 and 60 characters.', 'error');
      return;
    }

    if (contactName.length < 2 || contactName.length > 100) {
      showAlert('Validation Error', 'Contact Person Name must be between 2 and 100 characters.', 'error');
      return;
    }

    if (contactPhone.length < 7 || contactPhone.length > 25) {
      showAlert('Validation Error', 'Please enter a valid phone number (7 to 25 characters).', 'error');
      return;
    }

    var emailPattern = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!emailPattern.test(contactEmail)) {
      showAlert('Validation Error', 'Please enter a valid business email address.', 'error');
      return;
    }

    if (serviceTypes.length === 0) {
      showAlert('Validation Error', 'Please select at least one roadside service type that your business provides.', 'error');
      return;
    }

    if (operatingAddress.length < 5) {
      showAlert('Validation Error', 'Operating Base Address must be at least 5 characters.', 'error');
      return;
    }

    var lat = selectedCoords.latitude;
    var lng = selectedCoords.longitude;
    if (lat === null || lng === null || isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      showAlert('Location Required', 'Please set your workshop/dispatch base location using the map or "Detect Location" button.', 'error');
      return;
    }

    var termsChecked = document.getElementById('provider-terms-check');
    if (termsChecked && !termsChecked.checked) {
      showAlert('Consent Required', 'Please confirm that the submitted registration credentials and coordinates are genuine.', 'error');
      return;
    }

    var osmId = (document.getElementById('provider-osm-id') ? document.getElementById('provider-osm-id').value : '').trim();
    if (osmId) {
      if (!/^(node|way|relation)\/[0-9]+$/i.test(osmId)) {
        showAlert('Invalid OSM Format', 'OpenStreetMap ID must follow the canonical format: node/<id>, way/<id>, or relation/<id>.', 'error');
        return;
      }
    }

    // ── Safe Database Payload ──
    // Note: Do NOT send applicant_id, status, reviewed_by, or timestamps.
    // The database trigger will enforce server-side identity & initial 'Submitted' status.
    var payload = {
      business_name: businessName,
      business_registration_number: regNumber,
      contact_name: contactName,
      contact_phone: contactPhone,
      contact_email: contactEmail,
      service_types: serviceTypes,
      operating_address: operatingAddress,
      latitude: Number(lat),
      longitude: Number(lng),
      operating_hours: operatingHours
    };
    if (osmId) {
      payload.osm_id = osmId;
    }

    var supabase = getSupabase();
    if (!supabase) {
      showAlert('Database Error', 'Supabase client is not available. Please refresh the page.', 'error');
      return;
    }

    // Disable button during submission
    if (submitBtn) submitBtn.disabled = true;
    if (submitText) submitText.textContent = 'Submitting Application...';

    try {
      var insertRes = await supabase
        .from('provider_applications')
        .insert([payload]);

      // Fallback if osm_id column does not exist yet (pre-migration state)
      if (insertRes.error && insertRes.error.message && insertRes.error.message.indexOf('osm_id') !== -1) {
        delete payload.osm_id;
        insertRes = await supabase
          .from('provider_applications')
          .insert([payload]);
      }

      if (submitBtn) submitBtn.disabled = false;
      if (submitText) submitText.textContent = 'Submit Provider Application';

      if (insertRes.error) {
        var errMsg = insertRes.error.message || 'Failed to submit application.';
        // Duplicate active application partial index error
        if (insertRes.error.code === '23505' || errMsg.indexOf('active_applicant') !== -1) {
          errMsg = 'You already have an active application currently undergoing administrative review.';
        }
        showAlert('Application Submission Failed', errMsg, 'error');
        return;
      }

      // Success
      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'Application Submitted!',
          message: 'Your provider application for ' + businessName + ' was registered successfully.',
          type: 'success',
          duration: 5000
        });
      }

      // Refresh application view to show status card
      initProviderApplyPage();

    } catch (err) {
      if (submitBtn) submitBtn.disabled = false;
      if (submitText) submitText.textContent = 'Submit Provider Application';
      showAlert('Unexpected Error', err.message || 'An unexpected error occurred while submitting.', 'error');
    }

    function showAlert(title, message, type) {
      if (!alertElem) return;
      alertElem.className = 'form-alert-banner ' + (type || 'error') + ' mb-4';
      alertElem.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0; margin-top:2px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
        '<div><strong>' + escapeHtml(title) + '</strong><br>' + escapeHtml(message) + '</div>';
      alertElem.classList.remove('hidden');
      alertElem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }


  // ═════════════════════════════════════════════════════════════
  // PART 2: ADMIN APPLICATION REVIEW CONSOLE
  // ═════════════════════════════════════════════════════════════

  /**
   * Initialize or refresh the Admin Applications Review Page.
   */
  async function initAdminApplicationsPage() {
    var user = getUser();
    var supabase = getSupabase();
    var accessContainer = document.getElementById('admin-access-denied');
    var reviewContainer = document.getElementById('admin-review-content');
    var loadingElem = document.getElementById('admin-review-loading');

    if (accessContainer) accessContainer.classList.add('hidden');
    if (reviewContainer) reviewContainer.classList.add('hidden');
    if (loadingElem) loadingElem.classList.remove('hidden');

    // 1. Verify user's admin role on client as first line of defense
    // Note: The database RPCs enforce public.is_admin() as the ultimate security boundary.
    var isAdmin = user && user.isLoggedIn && (user.role === 'admin');

    if (!isAdmin && supabase && supabase.auth) {
      try {
        var sess = await supabase.auth.getSession();
        if (sess && sess.data && sess.data.session && sess.data.session.user) {
          if (window.RoadRescue.auth && typeof window.RoadRescue.auth.verifyAndSyncProfile === 'function') {
            var synced = await window.RoadRescue.auth.verifyAndSyncProfile(sess.data.session.user);
            if (synced && synced.role === 'admin') {
              isAdmin = true;
              user = synced;
            }
          }
        }
      } catch (e) {}
    }

    if (!isAdmin) {
      if (loadingElem) loadingElem.classList.add('hidden');
      if (accessContainer) accessContainer.classList.remove('hidden');
      return;
    }

    if (reviewContainer) reviewContainer.classList.remove('hidden');

    // Attach tab listeners
    setupAdminFilterTabs();

    // Attach modal confirm buttons
    setupAdminActionModals();

    // Fetch and render applications
    await fetchAndRenderAdminApplications();
  }

  /**
   * Fetch applications from public.provider_applications and render
   */
  async function fetchAndRenderAdminApplications() {
    var listContainer = document.getElementById('admin-applications-list');
    var loadingElem = document.getElementById('admin-review-loading');
    var supabase = getSupabase();

    if (loadingElem) loadingElem.classList.remove('hidden');

    try {
      var res = await supabase
        .from('provider_applications')
        .select('*')
        .order('created_at', { ascending: false });

      if (loadingElem) loadingElem.classList.add('hidden');

      if (res.error) {
        console.error('❌ [Road Rescue Admin] Query error:', res.error);
        if (listContainer) {
          listContainer.innerHTML =
            '<div class="card card-solid" style="padding: var(--space-8); text-align: center;">' +
              '<p style="color: var(--color-danger-400); font-weight: 600;">Unable to load applications.</p>' +
              '<p style="color: var(--color-text-muted); font-size: var(--text-sm);">' + escapeHtml(res.error.message) + '</p>' +
              '<button class="btn btn-outline btn-sm mt-4" id="btn-retry-admin-fetch">Retry</button>' +
            '</div>';
          var retryBtn = document.getElementById('btn-retry-admin-fetch');
          if (retryBtn) retryBtn.addEventListener('click', fetchAndRenderAdminApplications);
        }
        return;
      }

      adminApplicationsList = res.data || [];
      updateAdminCounts();
      renderFilteredAdminApplications();

    } catch (err) {
      if (loadingElem) loadingElem.classList.add('hidden');
      console.error('❌ [Road Rescue Admin] Exception querying applications:', err);
      if (listContainer) {
        listContainer.innerHTML = '<p style="color: var(--color-danger-400);">Error querying applications: ' + escapeHtml(err.message) + '</p>';
      }
    }
  }

  /**
   * Update count badges on filter tabs
   */
  function updateAdminCounts() {
    var counts = {
      all: adminApplicationsList.length,
      Submitted: 0,
      'Under Review': 0,
      Approved: 0,
      Rejected: 0
    };

    adminApplicationsList.forEach(function (app) {
      if (counts[app.status] !== undefined) {
        counts[app.status]++;
      }
    });

    var badgeAll = document.getElementById('count-tab-all');
    var badgeSub = document.getElementById('count-tab-submitted');
    var badgeRev = document.getElementById('count-tab-under-review');
    var badgeApp = document.getElementById('count-tab-approved');
    var badgeRej = document.getElementById('count-tab-rejected');

    if (badgeAll) badgeAll.textContent = counts.all;
    if (badgeSub) badgeSub.textContent = counts.Submitted;
    if (badgeRev) badgeRev.textContent = counts['Under Review'];
    if (badgeApp) badgeApp.textContent = counts.Approved;
    if (badgeRej) badgeRej.textContent = counts.Rejected;
  }

  /**
   * Filter and render applications
   */
  function renderFilteredAdminApplications() {
    var listContainer = document.getElementById('admin-applications-list');
    if (!listContainer) return;

    var filtered = adminApplicationsList.filter(function (app) {
      if (currentAdminFilter === 'all') return true;
      return app.status === currentAdminFilter;
    });

    if (filtered.length === 0) {
      listContainer.innerHTML =
        '<div class="card card-solid" style="padding: var(--space-12); text-align: center;">' +
          '<div style="width: 48px; height: 48px; border-radius: var(--radius-full); background: rgba(255,255,255,0.05); display: inline-flex; align-items: center; justify-content: center; margin-bottom: var(--space-3);">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-muted)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/></svg>' +
          '</div>' +
          '<h4 style="font-size: var(--text-base); font-weight: 600; color: var(--color-text-primary); margin-bottom: var(--space-1);">' +
            'No applications found' +
          '</h4>' +
          '<p style="font-size: var(--text-sm); color: var(--color-text-muted); margin: 0;">' +
            (currentAdminFilter === 'all' ? 'No provider applications have been submitted yet.' : 'No applications in "' + currentAdminFilter + '" status.') +
          '</p>' +
        '</div>';
      return;
    }

    var html = filtered.map(function (app) {
      var statusBadgeClass =
        app.status === 'Approved' ? 'badge-success' :
        app.status === 'Under Review' ? 'badge-primary' :
        app.status === 'Rejected' ? 'badge-danger' : 'badge-accent';

      var serviceTags = (app.service_types || []).map(function (s) {
        return '<span style="display:inline-block; margin:2px 4px 2px 0; padding:2px 8px; border-radius:12px; background:rgba(59,130,246,0.1); color:var(--color-primary-300); font-size:11px; font-weight:600; text-transform:capitalize;">' + escapeHtml(s) + '</span>';
      }).join('');

      var actionButtons = '';
      if (app.status === 'Submitted') {
        actionButtons =
          '<button class="btn btn-outline btn-sm btn-action-under-review" data-app-id="' + escapeHtml(app.id) + '">' +
            'Mark Under Review' +
          '</button>' +
          '<button class="btn btn-primary btn-sm btn-action-approve" data-app-id="' + escapeHtml(app.id) + '">' +
            'Approve' +
          '</button>' +
          '<button class="btn btn-danger btn-sm btn-action-reject" data-app-id="' + escapeHtml(app.id) + '">' +
            'Reject' +
          '</button>';
      } else if (app.status === 'Under Review') {
        actionButtons =
          '<button class="btn btn-primary btn-sm btn-action-approve" data-app-id="' + escapeHtml(app.id) + '">' +
            'Approve' +
          '</button>' +
          '<button class="btn btn-danger btn-sm btn-action-reject" data-app-id="' + escapeHtml(app.id) + '">' +
            'Reject' +
          '</button>';
      } else if (app.status === 'Approved') {
        actionButtons = '<span style="color:var(--color-success-400); font-size:12px; font-weight:600;">✓ Active Provider</span>';
      } else if (app.status === 'Rejected') {
        actionButtons = '<span style="color:var(--color-danger-400); font-size:12px; font-weight:600;">✕ Application Rejected</span>';
      }

      return (
        '<div class="card card-solid mb-4" style="padding: var(--space-5); transition: border-color 0.2s;" data-application-row="' + escapeHtml(app.id) + '">' +
          '<div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:var(--space-3); gap:var(--space-3); flex-wrap:wrap;">' +
            '<div>' +
              '<div style="display:flex; align-items:center; gap:var(--space-2); margin-bottom:var(--space-1);">' +
                '<span class="badge ' + statusBadgeClass + '">' + escapeHtml(app.status) + '</span>' +
                '<h3 style="font-size:var(--text-lg); font-weight:700; color:var(--color-text-primary); margin:0;">' + escapeHtml(app.business_name) + '</h3>' +
              '</div>' +
              '<div style="font-size:var(--text-xs); color:var(--color-text-muted);">' +
                'License / Reg: <code style="color:var(--color-accent-400); font-weight:600;">' + escapeHtml(app.business_registration_number) + '</code>' +
                (app.osm_id ? (' • OSM Claim: <code style="color:var(--color-primary-400); font-weight:600;">' + escapeHtml(app.osm_id) + '</code>') : '') +
                ' • Submitted ' + formatDate(app.created_at) +
              '</div>' +
            '</div>' +
            '<div style="display:flex; gap:var(--space-2); align-items:center; flex-wrap:wrap;">' +
              actionButtons +
            '</div>' +
          '</div>' +

          '<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:var(--space-3); font-size:var(--text-xs); padding:var(--space-3); background:rgba(0,0,0,0.15); border-radius:var(--radius-md); margin-bottom:var(--space-3);">' +
            '<div><span style="color:var(--color-text-muted);">Contact:</span> <strong style="color:var(--color-text-primary);">' + escapeHtml(app.contact_name) + '</strong> (' + escapeHtml(app.contact_phone) + ')</div>' +
            '<div><span style="color:var(--color-text-muted);">Email:</span> <span style="color:var(--color-text-primary);">' + escapeHtml(app.contact_email) + '</span></div>' +
            '<div><span style="color:var(--color-text-muted);">Hours:</span> <span style="color:var(--color-text-primary);">' + escapeHtml(app.operating_hours || '24/7') + '</span></div>' +
            '<div><span style="color:var(--color-text-muted);">Coordinates:</span> <span style="color:var(--color-primary-400); font-family:monospace;">' + Number(app.latitude).toFixed(4) + '°, ' + Number(app.longitude).toFixed(4) + '°</span></div>' +
          '</div>' +

          '<div style="font-size:var(--text-xs); margin-bottom:var(--space-2);">' +
            '<span style="color:var(--color-text-muted);">Operating Address:</span> ' +
            '<span style="color:var(--color-text-secondary);">' + escapeHtml(app.operating_address) + '</span>' +
          '</div>' +

          '<div style="font-size:var(--text-xs); display:flex; align-items:center; gap:var(--space-2); flex-wrap:wrap;">' +
            '<span style="color:var(--color-text-muted);">Services:</span>' +
            '<div>' + serviceTags + '</div>' +
          '</div>' +

          (app.rejection_reason ? (
            '<div class="form-alert-banner error mt-3" style="margin-bottom:0; font-size:12px;">' +
              '<strong>Rejection Reason:</strong> ' + escapeHtml(app.rejection_reason) +
            '</div>'
          ) : '') +

          (app.admin_notes ? (
            '<div style="margin-top:var(--space-2); font-size:11px; color:var(--color-text-muted); font-style:italic;">' +
              'Admin Notes: ' + escapeHtml(app.admin_notes) +
            '</div>'
          ) : '') +
        '</div>'
      );
    }).join('');

    listContainer.innerHTML = html;

    // Attach row action event delegation
    attachAdminCardActionListeners();
  }

  /**
   * Set up tab filtering listeners
   */
  function setupAdminFilterTabs() {
    var tabs = document.querySelectorAll('.admin-filter-tab');
    tabs.forEach(function (tab) {
      if (!tab.dataset.attached) {
        tab.dataset.attached = 'true';
        tab.addEventListener('click', function () {
          tabs.forEach(function (t) { t.classList.remove('active'); });
          tab.classList.add('active');
          currentAdminFilter = tab.getAttribute('data-filter') || 'all';
          renderFilteredAdminApplications();
        });
      }
    });

    var refreshBtn = document.getElementById('btn-admin-refresh-list');
    if (refreshBtn && !refreshBtn.dataset.attached) {
      refreshBtn.dataset.attached = 'true';
      refreshBtn.addEventListener('click', function () {
        fetchAndRenderAdminApplications();
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({ title: 'Refreshed', message: 'Applications list refreshed from database.', type: 'info', duration: 2500 });
        }
      });
    }
  }

  /**
   * Attach card button listeners for Under Review, Approve, Reject
   */
  function attachAdminCardActionListeners() {
    var listContainer = document.getElementById('admin-applications-list');
    if (!listContainer) return;

    // 1. Move to Under Review
    listContainer.querySelectorAll('.btn-action-under-review').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var appId = btn.getAttribute('data-app-id');
        btn.disabled = true;
        btn.textContent = 'Updating...';

        var supabase = getSupabase();
        try {
          // Requirement 6: Must invoke database RPC admin_set_application_under_review
          var res = await supabase.rpc('admin_set_application_under_review', {
            p_application_id: appId,
            p_admin_notes: 'Marked under review by administrator.'
          });

          if (res.error) {
            btn.disabled = false;
            btn.textContent = 'Mark Under Review';
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({ title: 'Update Failed', message: res.error.message, type: 'error', duration: 5000 });
            }
            return;
          }

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({ title: 'Application Updated', message: 'Status changed to "Under Review".', type: 'success', duration: 3500 });
          }

          await fetchAndRenderAdminApplications();

        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'Mark Under Review';
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({ title: 'Error', message: err.message, type: 'error' });
          }
        }
      });
    });

    // 2. Open Approve Modal
    listContainer.querySelectorAll('.btn-action-approve').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var appId = btn.getAttribute('data-app-id');
        var app = adminApplicationsList.find(function (a) { return a.id === appId; });
        if (!app) return;
        activeAppForAction = app;

        var nameElem = document.getElementById('modal-approve-business-name');
        var regElem = document.getElementById('modal-approve-reg');
        var latInput = document.getElementById('modal-approve-lat');
        var lngInput = document.getElementById('modal-approve-lng');
        var notesInput = document.getElementById('modal-approve-notes');
        var alertElem = document.getElementById('modal-approve-alert');

        if (nameElem) nameElem.textContent = app.business_name;
        if (regElem) regElem.textContent = app.business_registration_number;
        if (latInput) latInput.value = app.latitude != null ? app.latitude : '';
        if (lngInput) lngInput.value = app.longitude != null ? app.longitude : '';
        if (notesInput) notesInput.value = '';
        if (alertElem) alertElem.classList.add('hidden');

        if (window.RoadRescue.modal) {
          window.RoadRescue.modal.open('admin-approve-modal', btn);
        }
      });
    });

    // 3. Open Reject Modal
    listContainer.querySelectorAll('.btn-action-reject').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var appId = btn.getAttribute('data-app-id');
        var app = adminApplicationsList.find(function (a) { return a.id === appId; });
        if (!app) return;
        activeAppForAction = app;

        var nameElem = document.getElementById('modal-reject-business-name');
        var reasonInput = document.getElementById('modal-reject-reason');
        var notesInput = document.getElementById('modal-reject-notes');
        var alertElem = document.getElementById('modal-reject-alert');

        if (nameElem) nameElem.textContent = app.business_name;
        if (reasonInput) reasonInput.value = '';
        if (notesInput) notesInput.value = '';
        if (alertElem) alertElem.classList.add('hidden');

        if (window.RoadRescue.modal) {
          window.RoadRescue.modal.open('admin-reject-modal', btn);
        }
      });
    });
  }

  /**
   * Set up Approve & Reject modal submit listeners
   */
  function setupAdminActionModals() {
    // ── Approve Confirmation ──
    var confirmApproveBtn = document.getElementById('btn-confirm-approve-app');
    if (confirmApproveBtn && !confirmApproveBtn.dataset.attached) {
      confirmApproveBtn.dataset.attached = 'true';
      confirmApproveBtn.addEventListener('click', async function () {
        if (!activeAppForAction) return;

        var alertElem = document.getElementById('modal-approve-alert');
        var latInput = document.getElementById('modal-approve-lat');
        var lngInput = document.getElementById('modal-approve-lng');
        var notesInput = document.getElementById('modal-approve-notes');

        var latVal = latInput && latInput.value.trim() ? parseFloat(latInput.value.trim()) : null;
        var lngVal = lngInput && lngInput.value.trim() ? parseFloat(lngInput.value.trim()) : null;
        var notes = notesInput ? notesInput.value.trim() : null;

        // Coordinate pair consistency validation
        if ((latVal !== null && lngVal === null) || (latVal === null && lngVal !== null)) {
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = 'Verified latitude and longitude must both be provided together or both omitted.';
            alertElem.classList.remove('hidden');
          }
          return;
        }

        if (latVal !== null && (isNaN(latVal) || latVal < -90 || latVal > 90 || lngVal < -180 || lngVal > 180)) {
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = 'Invalid coordinates. Latitude must be [-90, 90] and Longitude [-180, 180].';
            alertElem.classList.remove('hidden');
          }
          return;
        }

        confirmApproveBtn.disabled = true;
        confirmApproveBtn.textContent = 'Approving...';

        var supabase = getSupabase();
        try {
          // Requirement 6: Must invoke database RPC admin_approve_provider_application
          var rpcRes = await supabase.rpc('admin_approve_provider_application', {
            p_application_id: activeAppForAction.id,
            p_verified_latitude: latVal,
            p_verified_longitude: lngVal,
            p_admin_notes: notes || null
          });

          confirmApproveBtn.disabled = false;
          confirmApproveBtn.textContent = 'Confirm & Approve Provider';

          if (rpcRes.error) {
            if (alertElem) {
              alertElem.className = 'form-alert-banner error mb-3';
              alertElem.textContent = rpcRes.error.message || 'Approval failed.';
              alertElem.classList.remove('hidden');
            }
            return;
          }

          if (window.RoadRescue.modal) {
            window.RoadRescue.modal.close('admin-approve-modal');
          }

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Provider Approved!',
              message: activeAppForAction.business_name + ' is now an approved provider.',
              type: 'success',
              duration: 5000
            });
          }

          activeAppForAction = null;
          await fetchAndRenderAdminApplications();

        } catch (err) {
          confirmApproveBtn.disabled = false;
          confirmApproveBtn.textContent = 'Confirm & Approve Provider';
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = err.message || 'Approval exception occurred.';
            alertElem.classList.remove('hidden');
          }
        }
      });
    }

    // ── Reject Confirmation ──
    var confirmRejectBtn = document.getElementById('btn-confirm-reject-app');
    if (confirmRejectBtn && !confirmRejectBtn.dataset.attached) {
      confirmRejectBtn.dataset.attached = 'true';
      confirmRejectBtn.addEventListener('click', async function () {
        if (!activeAppForAction) return;

        var alertElem = document.getElementById('modal-reject-alert');
        var reasonInput = document.getElementById('modal-reject-reason');
        var notesInput = document.getElementById('modal-reject-notes');

        var reason = reasonInput ? reasonInput.value.trim() : '';
        var notes = notesInput ? notesInput.value.trim() : null;

        if (reason.length === 0) {
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = 'A specific rejection reason is mandatory so the applicant understands the decision.';
            alertElem.classList.remove('hidden');
          }
          if (reasonInput) reasonInput.focus();
          return;
        }

        confirmRejectBtn.disabled = true;
        confirmRejectBtn.textContent = 'Rejecting...';

        var supabase = getSupabase();
        try {
          // Requirement 6: Must invoke database RPC admin_reject_provider_application
          var rpcRes = await supabase.rpc('admin_reject_provider_application', {
            p_application_id: activeAppForAction.id,
            p_rejection_reason: reason,
            p_admin_notes: notes || null
          });

          confirmRejectBtn.disabled = false;
          confirmRejectBtn.textContent = 'Confirm Rejection';

          if (rpcRes.error) {
            if (alertElem) {
              alertElem.className = 'form-alert-banner error mb-3';
              alertElem.textContent = rpcRes.error.message || 'Rejection failed.';
              alertElem.classList.remove('hidden');
            }
            return;
          }

          if (window.RoadRescue.modal) {
            window.RoadRescue.modal.close('admin-reject-modal');
          }

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Application Rejected',
              message: 'Rejection reason recorded for ' + activeAppForAction.business_name + '.',
              type: 'info',
              duration: 4000
            });
          }

          activeAppForAction = null;
          await fetchAndRenderAdminApplications();

        } catch (err) {
          confirmRejectBtn.disabled = false;
          confirmRejectBtn.textContent = 'Confirm Rejection';
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = err.message || 'Rejection exception occurred.';
            alertElem.classList.remove('hidden');
          }
        }
      });
    }
  }

  // ═════════════════════════════════════════════════════════════
  // ── PART 3: PROVIDER DISPATCHES & INCOMING REQUESTS CONSOLE ──
  // ═════════════════════════════════════════════════════════════

  var currentProviderRecord = null;
  var providerDispatchesList = [];
  var currentDispatchFilter = 'all';
  var providerRealtimeChannel = null;
  var providerPollTimer = null;
  var isProviderPolling = false;
  var audioAlertsEnabled = true;
  var activeDispatchForAction = null;
  var knownPendingIds = new Set();
  var audioContext = null;

  // Initialize audio alerts setting from storage
  try {
    var storedAlerts = localStorage.getItem('roadrescue_audio_alerts');
    if (storedAlerts !== null) {
      audioAlertsEnabled = storedAlerts === 'true';
    }
  } catch (e) {}

  /**
   * Synthesize dual-tone audio chime (587Hz -> 880Hz) using Web Audio API
   * alerting verified provider of new incoming emergency dispatches.
   */
  function playNotificationChime() {
    if (!audioAlertsEnabled) return;
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioContext) {
        audioContext = new AudioCtx();
      }
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }

      var now = audioContext.currentTime;

      // Tone 1: D5 (587.33 Hz)
      var osc1 = audioContext.createOscillator();
      var gain1 = audioContext.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0, now);
      gain1.gain.linearRampToValueAtTime(0.2, now + 0.04);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc1.connect(gain1);
      gain1.connect(audioContext.destination);
      osc1.start(now);
      osc1.stop(now + 0.3);

      // Tone 2: A5 (880 Hz)
      var osc2 = audioContext.createOscillator();
      var gain2 = audioContext.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880, now + 0.12);
      gain2.gain.setValueAtTime(0, now + 0.12);
      gain2.gain.linearRampToValueAtTime(0.25, now + 0.16);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(audioContext.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.55);
    } catch (e) {
      console.warn('⚠️ [Road Rescue Provider] Audio chime exception:', e);
    }
  }

  /**
   * Calculate straight-line Haversine distance between provider depot and breakdown coordinates.
   * Returns distance in kilometers (or null if coords missing).
   */
  function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
    if (typeof lat1 !== 'number' || typeof lon1 !== 'number' || typeof lat2 !== 'number' || typeof lon2 !== 'number') {
      return null;
    }
    if (isNaN(lat1) || isNaN(lon1) || isNaN(lat2) || isNaN(lon2)) {
      return null;
    }
    var R = 6371; // Earth's mean radius in km
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function formatTimeAgo(isoString) {
    if (!isoString) return 'Just now';
    var date = new Date(isoString);
    var diffMs = Date.now() - date.getTime();
    var diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60) return 'Just now';
    var diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return diffMin + ' min' + (diffMin > 1 ? 's' : '') + ' ago';
    var diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr + ' hr' + (diffHr > 1 ? 's' : '') + ' ago';
    var diffDays = Math.floor(diffHr / 24);
    return diffDays + ' day' + (diffDays > 1 ? 's' : '') + ' ago';
  }

  /**
   * Initializes the Provider Dispatches Console when user is verified provider.
   */
  async function initProviderDispatches() {
    var supabase = getSupabase();
    if (!supabase) return;

    var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
    if (!user || !user.isLoggedIn || !user.id) {
      try {
        var authRes = await supabase.auth.getUser();
        if (authRes && authRes.data && authRes.data.user) {
          user = {
            id: authRes.data.user.id,
            email: authRes.data.user.email,
            isLoggedIn: true,
            role: (authRes.data.user.user_metadata && authRes.data.user.user_metadata.role) || 'provider'
          };
          if (window.RoadRescue.dashboard && typeof window.RoadRescue.dashboard.setUser === 'function') {
            window.RoadRescue.dashboard.setUser(user);
          }
        }
      } catch (authErr) {
        console.warn('⚠️ [Road Rescue Provider] Auth session check note:', authErr);
      }
    }
    if (!user || !user.isLoggedIn) return;

    // Attach event listeners for audio toggle and filter pills
    setupProviderConsoleControls();

    // Attach modal response handlers
    setupProviderActionModals();

    // Load provider record and initial dispatches
    await loadProviderDispatches(true);
  }

  function setupProviderConsoleControls() {
    // 1. Audio alerts toggle button
    var audioBtn = document.getElementById('btn-toggle-sound-alerts');
    var soundIcon = document.getElementById('sound-alert-icon');
    var soundState = document.getElementById('sound-alert-state');
    if (audioBtn && !audioBtn.dataset.attached) {
      audioBtn.dataset.attached = 'true';
      if (soundState) soundState.textContent = audioAlertsEnabled ? 'ON' : 'OFF';
      if (soundIcon) soundIcon.textContent = audioAlertsEnabled ? '🔔' : '🔕';

      audioBtn.addEventListener('click', function () {
        audioAlertsEnabled = !audioAlertsEnabled;
        try {
          localStorage.setItem('roadrescue_audio_alerts', String(audioAlertsEnabled));
        } catch (e) {}
        if (soundState) soundState.textContent = audioAlertsEnabled ? 'ON' : 'OFF';
        if (soundIcon) soundIcon.textContent = audioAlertsEnabled ? '🔔' : '🔕';
        if (audioAlertsEnabled) {
          playNotificationChime();
        }
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: audioAlertsEnabled ? 'Audio Alerts Enabled' : 'Audio Alerts Muted',
            message: audioAlertsEnabled ? 'You will hear an emergency chime for new assigned requests.' : 'Incoming alerts are now muted.',
            type: 'info',
            duration: 3000
          });
        }
      });
    }

    // 2. Refresh button
    var refreshBtn = document.getElementById('btn-refresh-provider-dispatches');
    if (refreshBtn && !refreshBtn.dataset.attached) {
      refreshBtn.dataset.attached = 'true';
      refreshBtn.addEventListener('click', function () {
        loadProviderDispatches(true);
      });
    }

    // 3. Provider Logout button
    var logoutBtn = document.getElementById('provider-logout-btn');
    if (logoutBtn && !logoutBtn.dataset.attached) {
      logoutBtn.dataset.attached = 'true';
      logoutBtn.addEventListener('click', async function () {
        var supabase = getSupabase();
        if (supabase) {
          await supabase.auth.signOut();
        }
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
        }
        if (window.RoadRescue.navigation) {
          window.RoadRescue.navigation.navigate('#/portal-select');
        }
      });
    }

    // 4. Status Filter Pills
    document.querySelectorAll('#provider-filter-pills .filter-pill').forEach(function (pill) {
      if (!pill.dataset.attached) {
        pill.dataset.attached = 'true';
        pill.addEventListener('click', function () {
          var filterVal = pill.getAttribute('data-filter') || 'all';
          currentDispatchFilter = filterVal;
          document.querySelectorAll('#provider-filter-pills .filter-pill').forEach(function (p) {
            if (p === pill) {
              p.classList.add('active');
              p.setAttribute('aria-selected', 'true');
            } else {
              p.classList.remove('active');
              p.setAttribute('aria-selected', 'false');
            }
          });
          renderProviderDispatchesFeed();
        });
      }
    });

    // 5. Stat card shortcuts (clicking stat card switches filter)
    document.querySelectorAll('.provider-stat-card[data-filter-trigger], [data-filter-trigger]').forEach(function (card) {
      if (!card.dataset.attached) {
        card.dataset.attached = 'true';
        card.addEventListener('click', function () {
          var targetFilter = card.getAttribute('data-filter-trigger');
          if (!targetFilter) return;
          var pill = document.querySelector('#provider-filter-pills .filter-pill[data-filter="' + targetFilter + '"]');
          if (pill) {
            pill.click();
          }
        });
      }
    });
  }

  /**
   * Fetches provider station record from public.service_providers and all assigned
   * dispatches from public.dispatch_assignments under existing RLS policies.
   */
  async function loadProviderDispatches(forceRefresh) {
    var feedContainer = document.getElementById('provider-dispatches-feed');
    if (!feedContainer) return;

    var supabase = getSupabase();
    if (!supabase) return;

    var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
    if (!user || !user.isLoggedIn || !user.id) {
      try {
        var authRes = await supabase.auth.getUser();
        if (authRes && authRes.data && authRes.data.user) {
          user = {
            id: authRes.data.user.id,
            email: authRes.data.user.email,
            isLoggedIn: true,
            role: (authRes.data.user.user_metadata && authRes.data.user.user_metadata.role) || 'provider'
          };
          if (window.RoadRescue.dashboard && typeof window.RoadRescue.dashboard.setUser === 'function') {
            window.RoadRescue.dashboard.setUser(user);
          }
        }
      } catch (authErr) {
        console.warn('⚠️ [Road Rescue Provider] Auth session check note:', authErr);
      }
    }

    if (!user || !user.isLoggedIn || !user.id) {
      feedContainer.innerHTML = '<p class="text-muted p-4">Please sign in as a verified provider to access dispatches.</p>';
      return;
    }

    if (forceRefresh || providerDispatchesList.length === 0) {
      feedContainer.innerHTML =
        '<div class="tracking-skeleton">' +
          '<div class="skeleton-bar" style="width: 70%;"></div>' +
          '<div class="skeleton-bar" style="width: 90%;"></div>' +
          '<div class="skeleton-bar" style="width: 50%;"></div>' +
        '</div>';
    }

    try {
      // 1. Resolve Provider Record in public.service_providers
      // Uses exact schema columns: id, user_id, name, phone, rating, address, latitude, longitude, service_types, is_available, osm_id
      if (!currentProviderRecord || forceRefresh) {
        var provRes = await supabase
          .from('service_providers')
          .select('id, user_id, name, phone, rating, address, latitude, longitude, service_types, is_available, osm_id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (provRes.error && provRes.error.message && provRes.error.message.indexOf('osm_id') !== -1) {
          // Pre-migration fallback if osm_id column does not exist yet
          provRes = await supabase
            .from('service_providers')
            .select('id, user_id, name, phone, rating, address, latitude, longitude, service_types, is_available')
            .eq('user_id', user.id)
            .maybeSingle();
        }

        if (provRes.error) {
          console.error('❌ [Road Rescue Provider] Error loading service provider:', provRes.error);
        } else if (provRes.data) {
          currentProviderRecord = provRes.data;
        }
      }

      // Populate header if provider found
      if (currentProviderRecord) {
        var stationHeading = document.getElementById('provider-welcome-heading');
        var stationName = document.getElementById('provider-station-name');
        var depotAddr = document.getElementById('provider-depot-address');
        var stationPhone = document.getElementById('provider-station-phone');
        var stationRating = document.getElementById('provider-station-rating');
        var servicesBadge = document.getElementById('provider-services-badge');
        var osmBadge = document.getElementById('provider-station-osm');

        if (stationHeading) stationHeading.textContent = currentProviderRecord.name;
        if (stationName) stationName.textContent = currentProviderRecord.name;
        if (depotAddr) depotAddr.textContent = '📍 ' + (currentProviderRecord.address || 'Operational Depot');
        if (stationPhone) stationPhone.textContent = '📞 ' + (currentProviderRecord.phone || 'Direct Dispatch');
        if (stationRating) stationRating.textContent = '⭐ ' + (currentProviderRecord.rating ? Number(currentProviderRecord.rating).toFixed(1) : '5.0');
        if (servicesBadge && currentProviderRecord.service_types) {
          var sTypes = Array.isArray(currentProviderRecord.service_types) ? currentProviderRecord.service_types : [currentProviderRecord.service_types];
          servicesBadge.textContent = sTypes.map(function (s) { return s.charAt(0).toUpperCase() + s.slice(1); }).join(' • ');
        }

        if (osmBadge) {
          if (currentProviderRecord.osm_id) {
            osmBadge.innerHTML = '🗺️ OSM Linked: <code>' + escapeHtml(currentProviderRecord.osm_id) + '</code> <button type="button" id="btn-edit-station-osm" style="background:none; border:none; color:var(--color-primary-400); text-decoration:underline; cursor:pointer; font-size:10px; margin-left:4px;">Edit</button>';
            osmBadge.className = 'badge-partner';
            osmBadge.title = 'Canonical OpenStreetMap ID linked to this provider workshop';
          } else {
            osmBadge.innerHTML = '🗺️ OSM: Not Linked <button type="button" id="btn-edit-station-osm" style="background:none; border:none; color:var(--color-primary-400); text-decoration:underline; cursor:pointer; font-size:10px; margin-left:4px;">Link OSM</button>';
            osmBadge.className = 'badge badge-outline';
            osmBadge.title = 'Link your workshop with its OpenStreetMap business listing';
          }
          var editOsmBtn = document.getElementById('btn-edit-station-osm');
          if (editOsmBtn && !editOsmBtn.dataset.attached) {
            editOsmBtn.dataset.attached = 'true';
            editOsmBtn.addEventListener('click', handlePromptLinkOsmId);
          }
        }

        // Set up Realtime & auto-polling on provider's dispatches
        setupProviderRealtimeAndPolling(currentProviderRecord.id);
      }

      var providerId = currentProviderRecord ? currentProviderRecord.id : null;
      if (!providerId) {
        feedContainer.innerHTML =
          '<div class="card card-solid animate-fade-in" style="text-align: center; padding: var(--space-8);">' +
            '<div style="font-size: 36px; margin-bottom: var(--space-2);">🏢</div>' +
            '<h3 style="font-size: var(--text-base); margin-bottom: var(--space-2); color: var(--color-text-primary);">No Linked Service Provider Profile</h3>' +
            '<p style="font-size: var(--text-sm); color: var(--color-text-muted); margin-bottom: var(--space-4); max-width: 480px; margin-left: auto; margin-right: auto;">' +
              'Your user account has the provider role, but no active provider station record exists in <code>public.service_providers</code>. If you recently applied, your application is awaiting admin review.' +
            '</p>' +
            '<a href="#/provider-apply" class="btn btn-outline btn-sm">Check Application Status</a>' +
          '</div>';
        return;
      }

      // 2. Query dispatch_assignments for this provider
      // RLS Policy "dispatch_select_assigned_provider" ensures only assignments for provider_id = get_provider_id() are returned
      var dispRes = await supabase
        .from('dispatch_assignments')
        .select('id, request_id, provider_id, status, estimated_arrival_minutes, notes, assigned_at, updated_at, rescue_requests(id, request_number, service_type, vehicle_type, vehicle_model, registration_number, location_address, latitude, longitude, description, status, created_at, user_id, profiles:user_id(full_name, phone))')
        .eq('provider_id', providerId)
        .order('assigned_at', { ascending: false });

      if (dispRes.error) {
        console.error('❌ [Road Rescue Provider] Error querying dispatch_assignments:', dispRes.error);
        feedContainer.innerHTML =
          '<div class="form-alert-banner error" role="alert">' +
            '<strong>Database Error Loading Dispatches</strong><br>' +
            '<span>' + escapeHtml(dispRes.error.message || 'RLS check failed') + '</span><br>' +
            '<button type="button" class="btn btn-outline btn-sm mt-3" onclick="window.RoadRescue.provider.loadProviderDispatches(true)">Retry Database Query</button>' +
          '</div>';
        return;
      }

      var rawList = dispRes.data || [];

      // Detect new incoming pending requests to trigger chime
      var hadNewPending = false;
      rawList.forEach(function (disp) {
        if (disp.status === 'Pending') {
          if (!knownPendingIds.has(disp.id)) {
            hadNewPending = true;
            knownPendingIds.add(disp.id);
          }
        }
      });

      if (hadNewPending && !forceRefresh) {
        playNotificationChime();
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'New Emergency Dispatch Assigned!',
            message: 'A driver needs roadside assistance in your operational perimeter.',
            type: 'warning',
            duration: 6000
          });
        }
      }

      // Pre-calculate distance for each assignment
      providerDispatchesList = rawList.map(function (disp) {
        var req = disp.rescue_requests;
        var distKm = null;
        if (currentProviderRecord && currentProviderRecord.latitude && currentProviderRecord.longitude && req && req.latitude && req.longitude) {
          distKm = calculateHaversineDistance(
            Number(currentProviderRecord.latitude),
            Number(currentProviderRecord.longitude),
            Number(req.latitude),
            Number(req.longitude)
          );
        }
        disp._distanceKm = distKm;
        return disp;
      });

      // Update stat cards
      updateProviderMetrics(providerDispatchesList);

      // Render feed
      renderProviderDispatchesFeed();

    } catch (err) {
      console.error('❌ [Road Rescue Provider] Exception in loadProviderDispatches:', err);
      feedContainer.innerHTML =
        '<div class="form-alert-banner error">' +
          '<strong>Error Loading Dispatches:</strong> ' + escapeHtml(err.message || 'Network exception') +
        '</div>';
    }
  }

  function updateProviderMetrics(list) {
    var pendingCount = 0;
    var activeCount = 0;
    var completedCount = 0;
    var declinedCount = 0;

    list.forEach(function (d) {
      var s = d.status || '';
      if (s === 'Pending') pendingCount++;
      else if (s === 'Accepted') activeCount++;
      else if (s === 'Completed') completedCount++;
      else if (s === 'Declined') declinedCount++;
    });

    var statP = document.getElementById('provider-stat-pending');
    var statA = document.getElementById('provider-stat-active');
    var statC = document.getElementById('provider-stat-completed');
    var statD = document.getElementById('provider-stat-declined');
    var badgeP = document.getElementById('filter-badge-pending');

    if (statP) statP.textContent = String(pendingCount);
    if (statA) statA.textContent = String(activeCount);
    if (statC) statC.textContent = String(completedCount);
    if (statD) statD.textContent = String(declinedCount);

    if (badgeP) {
      if (pendingCount > 0) {
        badgeP.textContent = String(pendingCount);
        badgeP.style.display = 'inline-block';
      } else {
        badgeP.style.display = 'none';
      }
    }
  }

  /**
   * Renders dispatch cards filtered by the active pill.
   */
  function renderProviderDispatchesFeed() {
    var feedContainer = document.getElementById('provider-dispatches-feed');
    if (!feedContainer) return;

    var filtered = providerDispatchesList.filter(function (disp) {
      if (currentDispatchFilter === 'all') return true;
      if (currentDispatchFilter === 'pending') return disp.status === 'Pending';
      if (currentDispatchFilter === 'accepted') return disp.status === 'Accepted';
      if (currentDispatchFilter === 'completed') return disp.status === 'Completed';
      if (currentDispatchFilter === 'declined') return disp.status === 'Declined';
      return true;
    });

    if (filtered.length === 0) {
      var emptyMsg = 'No dispatches found in this tab.';
      if (currentDispatchFilter === 'pending') emptyMsg = 'No emergency requests currently awaiting your response. All clear!';
      else if (currentDispatchFilter === 'accepted') emptyMsg = 'No active dispatches currently in-progress.';
      else if (currentDispatchFilter === 'completed') emptyMsg = 'No completed rescues in your history log yet.';
      else if (currentDispatchFilter === 'declined') emptyMsg = 'No requests have been declined by your station.';

      feedContainer.innerHTML =
        '<div class="card card-solid animate-fade-in" style="text-align: center; padding: var(--space-8); margin-top: var(--space-2);">' +
          '<div style="font-size: 32px; margin-bottom: var(--space-2);">' + (currentDispatchFilter === 'pending' ? '✨' : '📋') + '</div>' +
          '<h3 style="font-size: var(--text-base); margin-bottom: var(--space-1); color: var(--color-text-primary);">' +
            (currentDispatchFilter !== 'all' ? 'No ' + currentDispatchFilter.charAt(0).toUpperCase() + currentDispatchFilter.slice(1) + ' Dispatches' : 'No Assigned Dispatches Found') +
          '</h3>' +
          '<p style="font-size: var(--text-xs); color: var(--color-text-muted); margin: 0; max-width: 420px; margin-left: auto; margin-right: auto;">' +
            emptyMsg +
          '</p>' +
        '</div>';
      return;
    }

    var serviceNames = {
      towing: 'Towing Service',
      tyre: 'Tyre Change',
      battery: 'Battery Jump-Start',
      fuel: 'Fuel Delivery',
      mechanics: 'Emergency Mechanic',
      general: 'Roadside Assistance'
    };

    var html = '';
    filtered.forEach(function (disp) {
      var req = disp.rescue_requests || {};
      var ticketNumber = req.request_number || ('RR-' + (disp.id ? disp.id.substring(0, 8).toUpperCase() : 'UNKNOWN'));
      var serviceType = req.service_type || 'general';
      var serviceTitle = serviceNames[serviceType] || serviceType;
      var loc = req.location_address || 'Location Coordinates Reported';
      var vModel = req.vehicle_model || 'Vehicle';
      var vType = req.vehicle_type || 'Standard';
      var vReg = req.registration_number || 'No Reg';
      var timeDisplay = formatTimeAgo(disp.assigned_at || disp.created_at);
      var driverProfile = req.profiles || {};
      var driverName = driverProfile.full_name || 'Driver Member';
      var driverPhone = driverProfile.phone || '';

      var cleanNotes = (req.description || '')
        .replace(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):[^\]]+\]/g, '')
        .replace(/\[Directed to Verified Provider:[^\]]+\]/g, '')
        .replace(/\[External Business Reference:[^\]]+\]/g, '')
        .trim();

      // Extract requested target OSM partner shop name if present
      var osmPartnerName = null;
      if (disp.notes) {
        var matchNotes = disp.notes.match(/linked OpenStreetMap partner:\s*([^()]+)/i);
        if (matchNotes && matchNotes[1]) {
          osmPartnerName = matchNotes[1].trim();
        }
      }
      if (!osmPartnerName && req.description) {
        var matchDesc = req.description.match(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):\s*([^(\]\n]+)/i);
        if (matchDesc && matchDesc[1]) {
          osmPartnerName = matchDesc[1].trim();
        }
      }

      // Distance Pill
      var distancePill = '';
      if (typeof disp._distanceKm === 'number') {
        var distText = disp._distanceKm < 1
          ? Math.round(disp._distanceKm * 1000) + ' m away'
          : disp._distanceKm.toFixed(1) + ' km away';
        distancePill = '<span class="distance-pill verified" title="Calculated from your depot coordinates">📍 ~' + distText + '</span>';
      } else if (req.latitude && req.longitude) {
        distancePill = '<span class="distance-pill">📍 GPS Available</span>';
      }

      // Status Badge (using real DB statuses)
      var statusBadgeHtml = '';
      var cardStatusClass = 'status-' + (disp.status || '').toLowerCase();
      if (disp.status === 'Pending') {
        statusBadgeHtml = '<span class="badge badge-warning" style="font-size: 11px; font-weight: 700; padding: 3px 8px;"><span class="realtime-pulse-dot" style="background:#f59e0b; margin-right:4px;"></span>Awaiting Your Response</span>';
      } else if (disp.status === 'Accepted') {
        var reqStatus = req.status || 'Assigned';
        var reqStatusColor = reqStatus === 'En Route' ? 'badge-primary' : 'badge-success';
        statusBadgeHtml = '<span class="badge ' + reqStatusColor + '" style="font-size: 11px; font-weight: 700; padding: 3px 8px;">✓ Accepted (' + reqStatus + ')</span>';
      } else if (disp.status === 'Declined') {
        statusBadgeHtml = '<span class="badge badge-danger" style="font-size: 11px; font-weight: 700; padding: 3px 8px;">✕ Declined</span>';
      } else if (disp.status === 'Completed') {
        statusBadgeHtml = '<span class="badge badge-success" style="font-size: 11px; font-weight: 700; padding: 3px 8px;">✓ Completed</span>';
      } else if (disp.status === 'Cancelled') {
        statusBadgeHtml = '<span class="badge badge-neutral" style="font-size: 11px; font-weight: 700; padding: 3px 8px;">Cancelled</span>';
      }

      // Actions Bar depending on status
      var actionsHtml = '';
      if (disp.status === 'Pending') {
        actionsHtml =
          '<div class="dispatch-actions-bar">' +
            '<div style="font-size: 11px; color: #fbbf24; display: flex; align-items: center; gap: 4px;">' +
              '<span class="realtime-pulse-dot" style="background:#f59e0b;"></span> Action required: Accept or decline this roadside emergency.' +
            '</div>' +
            '<div class="dispatch-actions-group">' +
              '<button type="button" class="btn btn-outline btn-danger btn-sm btn-provider-decline" data-dispatch-id="' + disp.id + '" style="font-size: 12px;">' +
                'Decline Request' +
              '</button>' +
              '<button type="button" class="btn btn-primary btn-sm btn-provider-accept" data-dispatch-id="' + disp.id + '" style="font-size: 12px; background: #10b981; border-color: #059669;">' +
                '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><polyline points="20 6 9 17 4 12"/></svg>' +
                'Accept Dispatch' +
              '</button>' +
            '</div>' +
          '</div>';
      } else if (disp.status === 'Accepted') {
        var reqStatus = (req.status || 'Assigned').toLowerCase();
        var progressBtn = '';
        if (reqStatus === 'assigned' || reqStatus === 'submitted') {
          progressBtn =
            '<button type="button" class="btn btn-primary btn-sm btn-provider-enroute" data-dispatch-id="' + disp.id + '" data-request-id="' + req.id + '" style="font-size: 12px;">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>' +
              'Depart & Mark En Route' +
            '</button>';
        } else if (reqStatus === 'en route' || reqStatus === 'enroute') {
          progressBtn =
            '<button type="button" class="btn btn-primary btn-sm btn-provider-resolve" data-dispatch-id="' + disp.id + '" data-request-id="' + req.id + '" style="font-size: 12px; background: #10b981; border-color: #059669;">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><polyline points="20 6 9 17 4 12"/></svg>' +
              'Complete & Mark Resolved' +
            '</button>';
        }

        var callDriverBtn = driverPhone
          ? '<a href="tel:' + escapeHtml(driverPhone) + '" class="btn btn-outline btn-sm" style="font-size: 12px;">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>' +
              'Call ' + escapeHtml(driverName) +
            '</a>'
          : '';

        actionsHtml =
          '<div class="dispatch-actions-bar">' +
            '<div style="font-size: 11px; color: var(--color-primary-300);">' +
              'ETA: ~' + (disp.estimated_arrival_minutes || 15) + ' mins • Driver: <strong>' + escapeHtml(driverName) + '</strong>' +
            '</div>' +
            '<div class="dispatch-actions-group">' +
              callDriverBtn +
              progressBtn +
            '</div>' +
          '</div>';
      } else if (disp.status === 'Declined') {
        actionsHtml =
          '<div style="font-size: 11px; color: var(--color-danger-400); background: rgba(239, 68, 68, 0.08); padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); border-left: 2px solid var(--color-danger-500);">' +
            '<strong>Refusal Reason Logged:</strong> "' + escapeHtml(disp.notes || 'No notes provided') + '"' +
          '</div>';
      } else if (disp.status === 'Completed') {
        actionsHtml =
          '<div style="font-size: 11px; color: #10b981; display: flex; align-items: center; gap: 4px;">' +
            '✓ Rescue operation completed and documented in audit log.' +
          '</div>';
      }

      var mapLink = (req.latitude && req.longitude)
        ? ' <a href="https://www.google.com/maps?q=' + req.latitude + ',' + req.longitude + '" target="_blank" rel="noopener noreferrer" style="color: var(--color-primary-400); text-decoration: underline; font-size: 11px; margin-left: 4px;">Map ↗</a>'
        : '';

      html +=
        '<div class="provider-dispatch-card ' + cardStatusClass + ' animate-fade-in" id="provider-disp-card-' + disp.id + '">' +
          '<div class="dispatch-card-header">' +
            '<div>' +
              '<div style="display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-1); flex-wrap: wrap;">' +
                '<span class="request-id-badge">#' + escapeHtml(ticketNumber) + '</span>' +
                distancePill +
                (osmPartnerName ? '<span class="badge badge-partner" style="font-size: 11px; font-weight: 700; padding: 2px 8px; background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 9999px;">🗺️ Target Shop: ' + escapeHtml(osmPartnerName) + '</span>' : '') +
              '</div>' +
              '<h3 style="font-size: var(--text-base); font-weight: 700; margin: 0; color: var(--color-text-primary);">' +
                escapeHtml(serviceTitle) +
              '</h3>' +
            '</div>' +
            '<div style="text-align: right;">' +
              statusBadgeHtml +
              '<div style="font-size: var(--text-xs); color: var(--color-text-muted); margin-top: var(--space-1);">' +
                timeDisplay +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="dispatch-meta-row">' +
            (osmPartnerName ?
              '<div class="dispatch-meta-field" style="color: #38bdf8; grid-column: 1 / -1;">' +
                '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' +
                '<span><strong>Target Shop Requested:</strong> ' + escapeHtml(osmPartnerName) + ' (OpenStreetMap Partner)</span>' +
              '</div>' : '') +
            '<div class="dispatch-meta-field">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' +
              '<span><strong>Location:</strong> ' + escapeHtml(loc) + mapLink + '</span>' +
            '</div>' +
            '<div class="dispatch-meta-field">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>' +
              '<span><strong>Vehicle:</strong> ' + escapeHtml(vModel) + ' (' + escapeHtml(vReg) + ')</span>' +
            '</div>' +
          '</div>' +

          (cleanNotes
            ? '<div class="dispatch-driver-notes">' +
                '<strong>Driver Reported Issue:</strong> ' + escapeHtml(cleanNotes) +
              '</div>'
            : '') +

          actionsHtml +
        '</div>';
    });

    feedContainer.innerHTML = html;

    // Attach click listeners to cards
    attachCardActionHandlers();
  }

  function attachCardActionHandlers() {
    // 1. Accept button -> opens accept modal
    document.querySelectorAll('.btn-provider-accept').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var dispId = btn.getAttribute('data-dispatch-id');
        var disp = providerDispatchesList.find(function (d) { return d.id === dispId; });
        if (!disp) return;
        openAcceptModal(disp);
      });
    });

    // 2. Decline button -> opens decline modal
    document.querySelectorAll('.btn-provider-decline').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var dispId = btn.getAttribute('data-dispatch-id');
        var disp = providerDispatchesList.find(function (d) { return d.id === dispId; });
        if (!disp) return;
        openDeclineModal(disp);
      });
    });

    // 3. Depart & Mark En Route
    document.querySelectorAll('.btn-provider-enroute').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var dispId = btn.getAttribute('data-dispatch-id');
        var reqId = btn.getAttribute('data-request-id');
        btn.disabled = true;
        btn.textContent = 'Updating...';
        await updateDispatchProgress(dispId, reqId, 'En Route');
      });
    });

    // 4. Complete & Mark Resolved
    document.querySelectorAll('.btn-provider-resolve').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var dispId = btn.getAttribute('data-dispatch-id');
        var reqId = btn.getAttribute('data-request-id');
        btn.disabled = true;
        btn.textContent = 'Completing...';
        await updateDispatchProgress(dispId, reqId, 'Resolved');
      });
    });
  }

  // ── Modal Handlers & Actions ──────────────────────────────────

  function setupProviderActionModals() {
    // 1. Confirm Accept Button
    var confirmAcceptBtn = document.getElementById('btn-confirm-accept-dispatch');
    if (confirmAcceptBtn && !confirmAcceptBtn.dataset.attached) {
      confirmAcceptBtn.dataset.attached = 'true';
      confirmAcceptBtn.addEventListener('click', async function () {
        if (!activeDispatchForAction) return;

        var etaInput = document.getElementById('provider-accept-eta');
        var etaMinutes = etaInput ? parseInt(etaInput.value, 10) : 15;
        if (isNaN(etaMinutes) || etaMinutes < 1) etaMinutes = 15;

        confirmAcceptBtn.disabled = true;
        var btnText = document.getElementById('btn-confirm-accept-text');
        if (btnText) btnText.textContent = 'Transacting Accept...';

        var alertElem = document.getElementById('provider-accept-alert');
        if (alertElem) alertElem.classList.add('hidden');

        try {
          var supabase = getSupabase();
          // Requirement 2: Call database atomic function accept_dispatch_assignment
          var rpcRes = await supabase.rpc('accept_dispatch_assignment', {
            p_assignment_id: activeDispatchForAction.id
          });

          if (rpcRes.error) {
            confirmAcceptBtn.disabled = false;
            if (btnText) btnText.textContent = 'Confirm & Accept Dispatch';
            if (alertElem) {
              alertElem.className = 'form-alert-banner error mb-3';
              var msg = rpcRes.error.message || 'Acceptance failed.';
              if (msg.indexOf('Race Detected') !== -1) {
                msg = 'Race Detected: Another provider has already accepted this request or it is no longer awaiting dispatch.';
              } else if (msg.indexOf('Access Denied') !== -1) {
                msg = 'Access Denied: You must be the assigned service provider to accept.';
              }
              alertElem.textContent = msg;
              alertElem.classList.remove('hidden');
            }
            return;
          }

          // Update estimated arrival minutes on the accepted assignment
          if (etaMinutes) {
            try {
              await supabase
                .from('dispatch_assignments')
                .update({ estimated_arrival_minutes: etaMinutes })
                .eq('id', activeDispatchForAction.id);
            } catch (etaErr) {
              console.warn('⚠️ [Road Rescue Provider] ETA update note:', etaErr);
            }
          }

          confirmAcceptBtn.disabled = false;
          if (btnText) btnText.textContent = 'Confirm & Accept Dispatch';

          if (window.RoadRescue.modal) {
            window.RoadRescue.modal.close('provider-accept-modal');
          }

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Dispatch Accepted!',
              message: 'Ticket confirmed. Unit assigned and driver notified with live ETA ~' + etaMinutes + ' mins.',
              type: 'success',
              duration: 5000
            });
          }

          activeDispatchForAction = null;
          await loadProviderDispatches(true);

        } catch (err) {
          confirmAcceptBtn.disabled = false;
          if (btnText) btnText.textContent = 'Confirm & Accept Dispatch';
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = err.message || 'Exception during dispatch acceptance.';
            alertElem.classList.remove('hidden');
          }
        }
      });
    }

    // 2. Preset reason change for Decline modal
    var declinePreset = document.getElementById('provider-decline-preset-reason');
    var declineCustomReq = document.getElementById('provider-decline-custom-req');
    if (declinePreset && !declinePreset.dataset.attached) {
      declinePreset.dataset.attached = 'true';
      declinePreset.addEventListener('change', function () {
        if (declineCustomReq) {
          declineCustomReq.style.display = declinePreset.value === 'Other' ? 'inline' : 'none';
        }
      });
    }

    // 3. Confirm Decline Button
    var confirmDeclineBtn = document.getElementById('btn-confirm-decline-dispatch');
    if (confirmDeclineBtn && !confirmDeclineBtn.dataset.attached) {
      confirmDeclineBtn.dataset.attached = 'true';
      confirmDeclineBtn.addEventListener('click', async function () {
        if (!activeDispatchForAction) return;

        var presetSelect = document.getElementById('provider-decline-preset-reason');
        var customNotesInput = document.getElementById('provider-decline-custom-notes');
        var alertElem = document.getElementById('provider-decline-alert');

        var presetVal = presetSelect ? presetSelect.value.trim() : '';
        var customVal = customNotesInput ? customNotesInput.value.trim() : '';

        if (!presetVal) {
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = 'Please select a decline reason category so the driver is informed.';
            alertElem.classList.remove('hidden');
          }
          if (presetSelect) presetSelect.focus();
          return;
        }

        if (presetVal === 'Other' && !customVal) {
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = 'Please provide a specific explanation when selecting "Other".';
            alertElem.classList.remove('hidden');
          }
          if (customNotesInput) customNotesInput.focus();
          return;
        }

        var fullReason = presetVal === 'Other' ? customVal : (customVal ? presetVal + ' (' + customVal + ')' : presetVal);

        confirmDeclineBtn.disabled = true;
        var btnText = document.getElementById('btn-confirm-decline-text');
        if (btnText) btnText.textContent = 'Declining...';

        try {
          var supabase = getSupabase();
          // Requirement 2: Secure database transition from 'Pending' to 'Declined'
          // Only updates granted columns (status, notes); updated_at is maintained by trigger
          var updateRes = await supabase
            .from('dispatch_assignments')
            .update({
              status: 'Declined',
              notes: fullReason
            })
            .eq('id', activeDispatchForAction.id)
            .eq('status', 'Pending'); // Validate status before updating

          if (updateRes.error) {
            confirmDeclineBtn.disabled = false;
            if (btnText) btnText.textContent = 'Confirm Decline';
            if (alertElem) {
              alertElem.className = 'form-alert-banner error mb-3';
              alertElem.textContent = updateRes.error.message || 'Failed to update dispatch status.';
              alertElem.classList.remove('hidden');
            }
            return;
          }

          confirmDeclineBtn.disabled = false;
          if (btnText) btnText.textContent = 'Confirm Decline';

          if (window.RoadRescue.modal) {
            window.RoadRescue.modal.close('provider-decline-modal');
          }

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Dispatch Declined',
              message: 'Driver informed of refusal reason. Ticket remains open for emergency reassignment.',
              type: 'info',
              duration: 5000
            });
          }

          activeDispatchForAction = null;
          await loadProviderDispatches(true);

        } catch (err) {
          confirmDeclineBtn.disabled = false;
          if (btnText) btnText.textContent = 'Confirm Decline';
          if (alertElem) {
            alertElem.className = 'form-alert-banner error mb-3';
            alertElem.textContent = err.message || 'Exception during dispatch decline.';
            alertElem.classList.remove('hidden');
          }
        }
      });
    }
  }

  function openAcceptModal(disp) {
    activeDispatchForAction = disp;
    var req = disp.rescue_requests || {};
    var ticketNumber = req.request_number || ('RR-' + (disp.id ? disp.id.substring(0, 8).toUpperCase() : 'UNKNOWN'));

    var ticketBadge = document.getElementById('accept-modal-ticket-id');
    var serviceName = document.getElementById('accept-modal-service-name');
    var locationElem = document.getElementById('accept-modal-location');
    var distElem = document.getElementById('accept-modal-distance');
    var vehicleElem = document.getElementById('accept-modal-vehicle');
    var notesElem = document.getElementById('accept-modal-notes');
    var alertElem = document.getElementById('provider-accept-alert');

    var osmPartnerName = null;
    if (disp.notes) {
      var matchNotes = disp.notes.match(/linked OpenStreetMap partner:\s*([^()]+)/i);
      if (matchNotes && matchNotes[1]) osmPartnerName = matchNotes[1].trim();
    }
    if (!osmPartnerName && req.description) {
      var matchDesc = req.description.match(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):\s*([^(\]\n]+)/i);
      if (matchDesc && matchDesc[1]) osmPartnerName = matchDesc[1].trim();
    }

    if (ticketBadge) ticketBadge.textContent = '#' + ticketNumber;
    if (serviceName) {
      var baseService = req.service_type ? (req.service_type.charAt(0).toUpperCase() + req.service_type.slice(1) + ' Rescue') : 'Roadside Assistance';
      if (osmPartnerName) {
        serviceName.innerHTML = escapeHtml(baseService) + ' &bull; <span class="badge badge-partner" style="font-size:10px;background:rgba(56,189,248,0.2);color:#38bdf8;padding:2px 6px;border-radius:4px;">OSM: ' + escapeHtml(osmPartnerName) + '</span>';
      } else {
        serviceName.textContent = baseService;
      }
    }
    if (locationElem) locationElem.textContent = req.location_address || 'Coordinates provided';
    if (distElem) {
      if (typeof disp._distanceKm === 'number') {
        distElem.textContent = '~' + disp._distanceKm.toFixed(1) + ' km away';
        distElem.style.display = 'inline-block';
      } else {
        distElem.style.display = 'none';
      }
    }
    if (vehicleElem) vehicleElem.textContent = (req.vehicle_model || 'Vehicle') + ' (' + (req.registration_number || 'No Reg') + ')';
    if (notesElem) {
      var clean = (req.description || '')
        .replace(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):[^\]]+\]/g, '')
        .replace(/\[Directed to Verified Provider:[^\]]+\]/g, '')
        .replace(/\[External Business Reference:[^\]]+\]/g, '')
        .trim();
      notesElem.textContent = clean || 'None provided';
    }
    if (alertElem) alertElem.classList.add('hidden');

    if (window.RoadRescue.modal) {
      window.RoadRescue.modal.open('provider-accept-modal');
    }
  }

  function openDeclineModal(disp) {
    activeDispatchForAction = disp;
    var req = disp.rescue_requests || {};
    var ticketNumber = req.request_number || ('RR-' + (disp.id ? disp.id.substring(0, 8).toUpperCase() : 'UNKNOWN'));

    var ticketBadge = document.getElementById('decline-modal-ticket-id');
    var serviceName = document.getElementById('decline-modal-service-name');
    var locationElem = document.getElementById('decline-modal-location');
    var alertElem = document.getElementById('provider-decline-alert');
    var presetSelect = document.getElementById('provider-decline-preset-reason');
    var customNotes = document.getElementById('provider-decline-custom-notes');

    if (ticketBadge) ticketBadge.textContent = '#' + ticketNumber;
    if (serviceName) serviceName.textContent = req.service_type ? (req.service_type.charAt(0).toUpperCase() + req.service_type.slice(1) + ' Request') : 'Rescue Request';
    if (locationElem) locationElem.textContent = req.location_address || 'Breakdown site';
    if (presetSelect) presetSelect.value = '';
    if (customNotes) customNotes.value = '';
    if (alertElem) alertElem.classList.add('hidden');

    if (window.RoadRescue.modal) {
      window.RoadRescue.modal.open('provider-decline-modal');
    }
  }

  /**
   * Advances the request lifecycle from 'Assigned' -> 'En Route' or 'En Route' -> 'Resolved'.
   * Invokes secure SECURITY DEFINER RPCs mark_dispatch_en_route and mark_dispatch_resolved
   * which verify provider ownership and state machine rules within the database.
   */
  async function updateDispatchProgress(dispatchId, requestId, targetStatus) {
    var supabase = getSupabase();
    if (!supabase) return;

    try {
      var rpcName = targetStatus === 'En Route' ? 'mark_dispatch_en_route' : 'mark_dispatch_resolved';
      var rpcRes = await supabase.rpc(rpcName, {
        p_assignment_id: dispatchId
      });

      if (rpcRes.error) {
        console.error('❌ [Road Rescue Provider] Error updating dispatch progress via RPC (' + rpcName + '):', rpcRes.error);
        var errMsg = rpcRes.error.message || 'Database rejected status progression.';
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Status Update Error',
            message: errMsg,
            type: 'error',
            duration: 5000
          });
        }
        await loadProviderDispatches(true);
        return;
      }

      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: targetStatus === 'En Route' ? 'Unit En Route' : 'Rescue Completed!',
          message: targetStatus === 'En Route'
            ? 'Unit marked En Route. Driver can now track your live travel progress.'
            : 'Ticket marked Resolved. Status audit history recorded in database.',
          type: 'success',
          duration: 4000
        });
      }

      await loadProviderDispatches(true);

    } catch (err) {
      console.error('❌ [Road Rescue Provider] Exception in updateDispatchProgress:', err);
      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'Exception Occurred',
          message: err.message || 'Network exception updating progress.',
          type: 'error',
          duration: 5000
        });
      }
      await loadProviderDispatches(true);
    }
  }

  /**
   * Sets up Supabase Realtime subscription on dispatch_assignments table,
   * coupled with resilient fallback polling every 12 seconds with visibility detection.
   */
  function setupProviderRealtimeAndPolling(providerId) {
    if (!providerId) return;

    var supabase = getSupabase();
    if (!supabase) return;

    // 1. Supabase Realtime channel
    if (!providerRealtimeChannel) {
      try {
        providerRealtimeChannel = supabase
          .channel('provider-dispatches-' + providerId)
          .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'dispatch_assignments',
            filter: 'provider_id=eq.' + providerId
          }, function (payload) {
            console.log('📡 [Road Rescue Provider Realtime] dispatch_assignments change:', payload.eventType, payload.new?.status);
            if (payload.eventType === 'INSERT' && payload.new && payload.new.status === 'Pending') {
              playNotificationChime();
            }
            loadProviderDispatches(false);
          })
          .on('postgres_changes', {
            event: 'UPDATE',
            schema: 'public',
            table: 'rescue_requests'
          }, function (payload) {
            console.log('📡 [Road Rescue Provider Realtime] rescue_requests update:', payload.new?.status);
            loadProviderDispatches(false);
          })
          .subscribe(function (status) {
            console.log('📡 [Road Rescue Provider Realtime] Channel status:', status);
          });
      } catch (rtErr) {
        console.warn('⚠️ [Road Rescue Provider Realtime] Realtime subscription exception:', rtErr);
      }
    }

    // 2. Resilient Auto-Polling every 12 seconds with visibility check
    if (!providerPollTimer) {
      providerPollTimer = setInterval(function () {
        if (document.hidden) return; // Pause polling when tab is inactive
        loadProviderDispatches(false);
      }, 12000);
    }
  }

  /**
   * Prompt provider to link or update their canonical OpenStreetMap business ID via secure RPC
   */
  async function handlePromptLinkOsmId() {
    var currentOsm = (currentProviderRecord && currentProviderRecord.osm_id) || '';
    var input = window.prompt(
      'Enter the canonical OpenStreetMap ID for your registered workshop depot:\n(Format: node/<id>, way/<id>, or relation/<id>, e.g. node/123456789)\n\nLeave empty to unlink.',
      currentOsm
    );
    if (input === null) return; // User cancelled

    var cleaned = input.trim();
    if (cleaned && !/^(node|way|relation)\/[0-9]+$/i.test(cleaned)) {
      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'Invalid Format',
          message: 'OSM ID must follow canonical format: node/<id>, way/<id>, or relation/<id>.',
          type: 'error'
        });
      } else {
        alert('OSM ID must follow canonical format: node/<id>, way/<id>, or relation/<id>.');
      }
      return;
    }

    var supabase = getSupabase();
    if (!supabase) return;

    try {
      var res = await supabase.rpc('link_provider_osm_id', {
        p_osm_id: cleaned || null,
        p_provider_id: currentProviderRecord ? currentProviderRecord.id : null
      });

      if (res.error) {
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Linking Failed',
            message: res.error.message || 'Could not link OSM ID.',
            type: 'error',
            duration: 5000
          });
        } else {
          alert('Linking Failed: ' + (res.error.message || 'Error linking OSM ID.'));
        }
        return;
      }

      if (currentProviderRecord) {
        currentProviderRecord.osm_id = cleaned || null;
      }

      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'OSM Identity Updated',
          message: cleaned ? ('Successfully linked to ' + cleaned) : 'OSM identity unlinked.',
          type: 'success',
          duration: 4000
        });
      }

      loadProviderDispatches(false);

    } catch (err) {
      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({ title: 'Error', message: err.message, type: 'error' });
      }
    }
  }

  function teardownProviderDispatches() {
    if (providerRealtimeChannel) {
      try {
        var supabase = getSupabase();
        if (supabase) supabase.removeChannel(providerRealtimeChannel);
      } catch (e) {}
        providerRealtimeChannel = null;
    }
    if (providerPollTimer) {
      clearInterval(providerPollTimer);
      providerPollTimer = null;
    }
    currentProviderRecord = null;
    providerDispatchesList = [];
    knownPendingIds.clear();
  }

  // ── Public Interface ─────────────────────────────────────────
  window.RoadRescue.provider = {
    initProviderApplyPage: initProviderApplyPage,
    initAdminApplicationsPage: initAdminApplicationsPage,
    fetchAndRenderAdminApplications: fetchAndRenderAdminApplications,
    initProviderDispatches: initProviderDispatches,
    loadProviderDispatches: loadProviderDispatches,
    renderProviderDispatchesFeed: renderProviderDispatchesFeed,
    teardownProviderDispatches: teardownProviderDispatches,
    openAcceptModal: openAcceptModal,
    openDeclineModal: openDeclineModal,
    updateDispatchProgress: updateDispatchProgress,
    handlePromptLinkOsmId: handlePromptLinkOsmId
  };

})();

