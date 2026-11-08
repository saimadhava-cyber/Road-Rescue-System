/* ================================================================
   ROAD RESCUE SYSTEM — User Dashboard & Rescue Request Module
   ================================================================
   Handles the driver dashboard, vehicle profile management,
   simulated rescue request creation, browser geolocation detection,
   and demo request tracking using localStorage.

   SECURITY & DEMO NOTICE:
   This module stores only non-sensitive demo vehicle data and
   simulated request history in the browser's localStorage.
   Passwords, security tokens, or authentication credentials are
   NEVER stored here. No real emergency dispatch or fleet contact occurs.
   ================================================================ */

(function () {
  'use strict';

  // Global namespace
  window.RoadRescue = window.RoadRescue || {};

  // Storage Keys
  var STORAGE_KEYS = {
    VEHICLE: 'road_rescue_demo_vehicle',
    REQUESTS: 'road_rescue_demo_requests',
    USER: 'road_rescue_demo_user',
    ACTIVE_FILTER: 'road_rescue_requests_filter'
  };

  // Friendly Service Display Names
  var SERVICE_NAMES = {
    towing: 'Towing Service',
    tyre: 'Tyre Change & Repair',
    battery: 'Battery Jump-Start',
    fuel: 'Emergency Fuel Delivery',
    mechanics: 'Nearby Mechanics & Diagnostic',
    general: 'General Breakdown Support'
  };

  // Default Initial Seed Vehicle
  var defaultVehicle = {
    type: 'SUV',
    model: '2023 Toyota RAV4 AWD',
    regNumber: 'KA-01-AB-1234'
  };

  // Default Initial Sample Requests (Clearly marked as sample)
  var sampleRequests = [
    {
      id: 'RR-2026-4012',
      service: 'towing',
      serviceName: 'Towing Service',
      vehicleType: 'SUV',
      vehicleModel: '2023 Toyota RAV4 AWD',
      regNumber: 'KA-01-AB-1234',
      location: 'Outer Ring Road near Marathahalli, Bengaluru',
      description: 'Engine temperature critical warning on flyover shoulder.',
      status: 'En Route',
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(), // 2 hrs ago
      isSample: true
    },
    {
      id: 'RR-2026-3829',
      service: 'battery',
      serviceName: 'Battery Jump-Start',
      vehicleType: 'SUV',
      vehicleModel: '2023 Toyota RAV4 AWD',
      regNumber: 'KA-01-AB-1234',
      location: 'Basement Parking B2, Phoenix Mall',
      description: 'Battery completely drained after headlights remained on.',
      status: 'Resolved',
      createdAt: new Date(Date.now() - 3600000 * 48).toISOString(), // 2 days ago
      isSample: true
    },
    {
      id: 'RR-2026-2914',
      service: 'tyre',
      serviceName: 'Tyre Change & Repair',
      vehicleType: 'SUV',
      vehicleModel: '2023 Toyota RAV4 AWD',
      regNumber: 'KA-01-AB-1234',
      location: 'Koramangala 80 Feet Road, near Sony World Signal',
      description: 'Puncture caused by metal debris on road shoulder.',
      status: 'Assigned',
      createdAt: new Date(Date.now() - 3600000 * 96).toISOString(), // 4 days ago
      isSample: true
    }
  ];

  // ── Storage Helpers ───────────────────────────────────────────

  function getStoredItem(key, fallback) {
    try {
      var item = localStorage.getItem(key);
      return item ? JSON.parse(item) : fallback;
    } catch (e) {
      console.warn('localStorage read error for key ' + key + ':', e);
      return fallback;
    }
  }

  function setStoredItem(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('localStorage write error for key ' + key + ':', e);
    }
  }

  // ── Data Access API ───────────────────────────────────────────

  // Protected in-memory vehicle state from Supabase
  var currentVehicle = null;
  var userVehicles = [];
  var isLoadingVehicle = false;
  var vehicleLoadPromise = null;
  var lastLoadedUserId = null;

  function getVehicle() {
    if (currentVehicle) {
      return {
        id: currentVehicle.id,
        type: currentVehicle.vehicle_type || 'SUV',
        model: currentVehicle.model || '',
        regNumber: currentVehicle.registration_number || '',
        isPrimary: !!currentVehicle.is_primary,
        isRegistered: true,
        raw: currentVehicle
      };
    }
    // Check non-sensitive cached vehicle if available before initial fetch completes
    var cached = getStoredItem(STORAGE_KEYS.VEHICLE, null);
    if (cached && cached.model && cached.regNumber) {
      return {
        id: cached.id || null,
        type: cached.type || 'SUV',
        model: cached.model,
        regNumber: cached.regNumber,
        isPrimary: true,
        isRegistered: true,
        raw: null
      };
    }
    return {
      id: null,
      type: '',
      model: '',
      regNumber: '',
      isPrimary: false,
      isRegistered: false,
      raw: null
    };
  }

  function clearVehicleState() {
    currentVehicle = null;
    userVehicles = [];
    isLoadingVehicle = false;
    vehicleLoadPromise = null;
    lastLoadedUserId = null;
    try {
      localStorage.removeItem(STORAGE_KEYS.VEHICLE);
    } catch (e) { }
    renderVehicleCard();
  }

  function getFriendlyDbError(err, regNumber) {
    if (!err) return 'Unknown database error.';
    var code = err.code || '';
    var msg = (err.message || '').toLowerCase();
    if (code === '23505' || msg.indexOf('duplicate key') !== -1 || msg.indexOf('unique') !== -1) {
      return 'Registration number "' + regNumber + '" is already registered in the system.';
    }
    if (code === '42501' || msg.indexOf('permission denied') !== -1) {
      return 'Database Permission Denied: Row Level Security prevented saving this vehicle.';
    }
    if (code === '23514' || msg.indexOf('check constraint') !== -1) {
      return 'Invalid vehicle type or format rejected by database constraint.';
    }
    return err.message || 'Database error occurred while saving vehicle.';
  }

  /**
   * Loads vehicles for the authenticated user from Supabase public.vehicles table.
   * Prevents duplicate/stale asynchronous loads.
   */
  async function loadUserVehicle(forceRefresh) {
    var user = getUser();
    if (!user || !user.isLoggedIn || !user.id) {
      clearVehicleState();
      return null;
    }

    if (!forceRefresh && lastLoadedUserId === user.id && currentVehicle) {
      return currentVehicle;
    }

    if (isLoadingVehicle && vehicleLoadPromise) {
      return vehicleLoadPromise;
    }

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      console.warn('⚠️ [Road Rescue Dashboard] Supabase client not available to load vehicles.');
      return null;
    }

    isLoadingVehicle = true;
    vehicleLoadPromise = (async function () {
      try {
        var res = await supabase
          .from('vehicles')
          .select('id, user_id, vehicle_type, model, registration_number, is_primary, created_at, updated_at')
          .eq('user_id', user.id)
          .order('is_primary', { ascending: false })
          .order('created_at', { ascending: false });

        isLoadingVehicle = false;
        vehicleLoadPromise = null;

        if (res.error) {
          console.error('❌ [Road Rescue Dashboard] Error querying vehicles:', res.error.message);
          var isPermError = (res.error.code === '42501' || (res.error.message && res.error.message.toLowerCase().indexOf('permission denied') !== -1));
          if (isPermError && window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Vehicle Access Error',
              message: 'Database permission denied when loading vehicles (RLS check failed).',
              type: 'error',
              duration: 6000
            });
          }
          return currentVehicle;
        }

        userVehicles = res.data || [];
        lastLoadedUserId = user.id;

        if (userVehicles.length > 0) {
          var primary = userVehicles.find(function (v) { return v.is_primary; }) || userVehicles[0];
          currentVehicle = primary;
          setStoredItem(STORAGE_KEYS.VEHICLE, {
            id: primary.id,
            type: primary.vehicle_type,
            model: primary.model,
            regNumber: primary.registration_number
          });
        } else {
          currentVehicle = null;
          try {
            localStorage.removeItem(STORAGE_KEYS.VEHICLE);
          } catch (e) { }
        }

        renderVehicleCard();
        return currentVehicle;
      } catch (err) {
        isLoadingVehicle = false;
        vehicleLoadPromise = null;
        console.error('❌ [Road Rescue Dashboard] Exception querying vehicles:', err);
        return currentVehicle;
      }
    })();

    return vehicleLoadPromise;
  }

  /**
   * Saves new vehicle or updates existing vehicle in Supabase public.vehicles table.
   * Filters updates strictly by both vehicle ID and user ID.
   */
  async function saveUserVehicle(vehicleData) {
    var user = getUser();
    if (!user || !user.isLoggedIn || !user.id) {
      return { success: false, error: 'You must be signed in to save vehicle details.' };
    }

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      return { success: false, error: 'Supabase client is not initialized.' };
    }

    try {
      var isUpdatingExisting = !!(currentVehicle && currentVehicle.id);

      if (isUpdatingExisting) {
        // UPDATE existing vehicle record filtered strictly by vehicle id AND user_id
        var updateRes = await supabase
          .from('vehicles')
          .update({
            vehicle_type: vehicleData.type,
            model: vehicleData.model,
            registration_number: vehicleData.regNumber,
            updated_at: new Date().toISOString()
          })
          .eq('id', currentVehicle.id)
          .eq('user_id', user.id)
          .select()
          .single();

        if (updateRes.error) {
          console.error('❌ [Road Rescue Dashboard] Vehicle update error:', updateRes.error);
          var friendlyUpdateErr = getFriendlyDbError(updateRes.error, vehicleData.regNumber);
          return { success: false, error: friendlyUpdateErr };
        }

        currentVehicle = updateRes.data;
        var idx = userVehicles.findIndex(function (v) { return v.id === updateRes.data.id; });
        if (idx !== -1) {
          userVehicles[idx] = updateRes.data;
        } else {
          userVehicles.unshift(updateRes.data);
        }
      } else {
        // INSERT new primary vehicle
        var insertRes = await supabase
          .from('vehicles')
          .insert([{
            user_id: user.id,
            vehicle_type: vehicleData.type,
            model: vehicleData.model,
            registration_number: vehicleData.regNumber,
            is_primary: true
          }])
          .select()
          .single();

        if (insertRes.error) {
          console.error('❌ [Road Rescue Dashboard] Vehicle insert error:', insertRes.error);
          var friendlyInsertErr = getFriendlyDbError(insertRes.error, vehicleData.regNumber);
          return { success: false, error: friendlyInsertErr };
        }

        currentVehicle = insertRes.data;
        userVehicles.unshift(insertRes.data);
      }

      setStoredItem(STORAGE_KEYS.VEHICLE, {
        id: currentVehicle.id,
        type: currentVehicle.vehicle_type,
        model: currentVehicle.model,
        regNumber: currentVehicle.registration_number
      });

      renderVehicleCard();
      return { success: true, data: currentVehicle };
    } catch (err) {
      console.error('❌ [Road Rescue Dashboard] Exception saving vehicle:', err);
      return { success: false, error: err.message || 'Network error occurred while saving vehicle.' };
    }
  }

  function saveVehicle(vehicleData) {
    saveUserVehicle(vehicleData);
  }

  // ── Rescue Requests Data Layer (Supabase) ───────────────────
  var userRequests = [];
  var isLoadingRequests = false;
  var requestsLoadPromise = null;
  var lastLoadedRequestsUserId = null;
  var capturedGpsCoords = null;

  // ── Realtime & Polling State ────────────────────────────────
  var activeRealtimeChannel = null;
  var trackingPollingInterval = null;
  var isVisibilityListenerAttached = false;
  var activeTrackingUserId = null;
  var activeTrackingModalRequestId = null;

  function isTrackingViewActive() {
    var dashboardElem = document.getElementById('dashboard-page');
    var historyElem = document.getElementById('history-page');
    var isDashboardActive = dashboardElem && !dashboardElem.classList.contains('hidden');
    var isHistoryActive = historyElem && !historyElem.classList.contains('hidden');
    return isDashboardActive || isHistoryActive;
  }

  function setupRequestsRealtimeAndPolling(userId) {
    if (!userId) return;

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) return;

    // Maintain polling if channel is already active for this user
    if (activeTrackingUserId === userId && activeRealtimeChannel) {
      ensurePollingActive();
      return;
    }

    teardownRequestsRealtimeAndPolling();
    activeTrackingUserId = userId;

    try {
      // 1. Supabase Realtime Channel: Listen for driver's rescue_requests and associated dispatch_assignments
      activeRealtimeChannel = supabase.channel('driver-tracking-' + userId)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'rescue_requests',
          filter: 'user_id=eq.' + userId
        }, function (payload) {
          console.log('⚡ [Realtime] Driver rescue_requests updated:', payload.eventType, payload.new ? payload.new.status : '');
          loadUserRequests(true);
        })
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'dispatch_assignments'
        }, function (payload) {
          console.log('⚡ [Realtime] Driver dispatch_assignments updated:', payload.eventType);
          loadUserRequests(true);
        })
        .subscribe(function (status, err) {
          if (err) {
            console.warn('⚠️ [Realtime] Subscription error, fallback polling active:', err);
          } else {
            console.log('⚡ [Realtime] Channel subscription status:', status);
          }
        });
    } catch (realtimeErr) {
      console.warn('⚠️ [Realtime] Exception setting up realtime subscription:', realtimeErr);
    }

    // 2. Sensible Polling Fallback (every 10 seconds)
    ensurePollingActive();

    // 3. Document Visibility Listener (pause when page hidden, resume & refresh when visible)
    if (!isVisibilityListenerAttached) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          if (trackingPollingInterval) {
            clearInterval(trackingPollingInterval);
            trackingPollingInterval = null;
          }
        } else {
          var user = getUser();
          if (user && user.isLoggedIn && isTrackingViewActive()) {
            loadUserRequests(true);
            ensurePollingActive();
          }
        }
      });
      isVisibilityListenerAttached = true;
    }
  }

  function ensurePollingActive() {
    if (!trackingPollingInterval) {
      trackingPollingInterval = setInterval(function () {
        if (!document.hidden && isTrackingViewActive()) {
          loadUserRequests(true);
        }
      }, 10000);
    }
  }

  function teardownRequestsRealtimeAndPolling() {
    if (trackingPollingInterval) {
      clearInterval(trackingPollingInterval);
      trackingPollingInterval = null;
    }
    if (activeRealtimeChannel) {
      var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
      if (supabase && typeof supabase.removeChannel === 'function') {
        try {
          supabase.removeChannel(activeRealtimeChannel);
        } catch (e) {
          console.warn('Error removing realtime channel:', e);
        }
      }
      activeRealtimeChannel = null;
    }
    activeTrackingUserId = null;

    if (window.RoadRescue.provider && typeof window.RoadRescue.provider.teardownProviderDispatches === 'function') {
      window.RoadRescue.provider.teardownProviderDispatches();
    }
  }

  function getRequests() {
    return userRequests.slice();
  }

  function clearRequestState() {
    teardownRequestsRealtimeAndPolling();
    userRequests = [];
    isLoadingRequests = false;
    requestsLoadPromise = null;
    lastLoadedRequestsUserId = null;
    capturedGpsCoords = null;
    activeTrackingModalRequestId = null;
    try {
      localStorage.removeItem(STORAGE_KEYS.REQUESTS);
    } catch (e) { }
    if (typeof clearSelectedRescueTarget === 'function') {
      clearSelectedRescueTarget();
    }
    if (locationMarker && locationMap) {
      try {
        locationMap.removeLayer(locationMarker);
        locationMarker = null;
      } catch (e) { }
    }
    renderRequestsFeed();
  }

  function getFriendlyRequestDbError(err) {
    if (!err) return 'Unknown database error.';
    var code = err.code || '';
    var msg = (err.message || '').toLowerCase();
    if (code === '42501' || msg.indexOf('permission denied') !== -1) {
      return 'Database Permission Denied: Row Level Security prevented saving this request.';
    }
    if (code === '23503' || msg.indexOf('foreign key') !== -1) {
      return 'Invalid account or vehicle reference. Please ensure your profile is verified.';
    }
    if (code === '23514' || msg.indexOf('check constraint') !== -1) {
      return 'Request details rejected by database validation constraints.';
    }
    return err.message || 'Database error occurred while submitting rescue request.';
  }

  /**
   * Loads rescue requests for the authenticated user from Supabase public.rescue_requests table.
   * Also resolves assigned service providers from public.dispatch_assignments.
   */
  async function loadUserRequests(forceRefresh) {
    var user = getUser();
    if (!user || !user.isLoggedIn || !user.id) {
      clearRequestState();
      return [];
    }

    if (!forceRefresh && lastLoadedRequestsUserId === user.id && userRequests.length > 0) {
      return userRequests;
    }

    if (isLoadingRequests && requestsLoadPromise) {
      return requestsLoadPromise;
    }

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      console.warn('⚠️ [Road Rescue Dashboard] Supabase client not available to load rescue requests.');
      return [];
    }

    isLoadingRequests = true;
    requestsLoadPromise = (async function () {
      try {
        var res = await supabase
          .from('rescue_requests')
          .select('id, request_number, user_id, vehicle_id, vehicle_type, vehicle_model, registration_number, service_type, location_address, latitude, longitude, description, status, created_at, updated_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        isLoadingRequests = false;
        requestsLoadPromise = null;

        if (res.error) {
          console.error('❌ [Road Rescue Dashboard] Error querying rescue_requests:', res.error);
          var isPermError = (res.error.code === '42501' || (res.error.message && res.error.message.toLowerCase().indexOf('permission denied') !== -1));
          if (isPermError && window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Request Access Error',
              message: 'Database permission denied when loading rescue requests (RLS check failed).',
              type: 'error',
              duration: 6000
            });
          }
          return userRequests;
        }

        userRequests = res.data || [];
        lastLoadedRequestsUserId = user.id;

        // Fetch dispatch assignments for these requests to resolve assigned providers
        var reqIds = userRequests.map(function (r) { return r.id; });
        if (reqIds.length > 0) {
          try {
            var dispRes = await supabase
              .from('dispatch_assignments')
              .select('id, request_id, provider_id, status, estimated_arrival_minutes, notes, assigned_at, service_providers(id, name, phone, rating, address)')
              .in('request_id', reqIds);

            if (dispRes.data && dispRes.data.length > 0) {
              dispRes.data.forEach(function (disp) {
                var parentReq = userRequests.find(function (r) { return r.id === disp.request_id; });
                if (parentReq) {
                  // Prioritize Accepted assignment or any assigned unit
                  if (disp.status === 'Accepted' || (!parentReq.assigned_dispatch && disp.status === 'Pending')) {
                    parentReq.assigned_dispatch = disp;
                    parentReq.assigned_provider = disp.service_providers || null;
                  } else if (disp.status === 'Declined') {
                    parentReq.declined_dispatches = parentReq.declined_dispatches || [];
                    parentReq.declined_dispatches.push(disp);
                  }
                }
              });
            }
          } catch (dispErr) {
            console.warn('⚠️ [Road Rescue Tracking] Could not fetch dispatch assignments:', dispErr);
          }
        }

        // Maintain Realtime subscription and polling
        setupRequestsRealtimeAndPolling(user.id);

        renderRequestsFeed();

        // If tracking modal is open, refresh modal view
        if (activeTrackingModalRequestId) {
          var openReq = userRequests.find(function (r) { return r.id === activeTrackingModalRequestId; });
          if (openReq) {
            renderModalRequestDetails(openReq, false);
          }
        }

        return userRequests;
      } catch (err) {
        isLoadingRequests = false;
        requestsLoadPromise = null;
        console.error('❌ [Road Rescue Dashboard] Exception querying rescue_requests:', err);
        return userRequests;
      }
    })();

    return requestsLoadPromise;
  }

  /**
   * Submits a new rescue request to Supabase public.rescue_requests table.
   * The database trigger generates request_number and sets the initial status.
   */
  async function createRescueRequest(requestData) {
    var user = getUser();
    if (!user || !user.isLoggedIn || !user.id) {
      return { success: false, error: 'You must be signed in to submit a rescue request.' };
    }

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      return { success: false, error: 'Supabase client is not initialized.' };
    }

    // Verify vehicle linkage: associate vehicle_id only if registered to current user
    var vehicle = getVehicle();
    var vehicleId = (vehicle && vehicle.isRegistered && vehicle.id) ? vehicle.id : null;

    // Validate service_type constraint: ('towing', 'tyre', 'battery', 'fuel', 'mechanics', 'general')
    var validServices = ['towing', 'tyre', 'battery', 'fuel', 'mechanics', 'general'];
    var serviceVal = (requestData.service || '').toLowerCase();
    if (validServices.indexOf(serviceVal) === -1) {
      serviceVal = 'general';
    }

    var insertPayload = {
      user_id: user.id,
      vehicle_id: vehicleId,
      vehicle_type: requestData.vehicleType || (vehicle ? vehicle.type : 'SUV') || 'SUV',
      vehicle_model: requestData.vehicleModel || 'Unknown Model',
      registration_number: requestData.regNumber || 'Unknown Reg',
      service_type: serviceVal,
      location_address: requestData.location,
      latitude: (typeof requestData.latitude === 'number' && !isNaN(requestData.latitude)) ? requestData.latitude : (capturedGpsCoords && typeof capturedGpsCoords.latitude === 'number' && !isNaN(capturedGpsCoords.latitude) ? capturedGpsCoords.latitude : null),
      longitude: (typeof requestData.longitude === 'number' && !isNaN(requestData.longitude)) ? requestData.longitude : (capturedGpsCoords && typeof capturedGpsCoords.longitude === 'number' && !isNaN(capturedGpsCoords.longitude) ? capturedGpsCoords.longitude : null),
      description: requestData.description || null
    };

    try {
      var res = await supabase
        .from('rescue_requests')
        .insert([insertPayload])
        .select()
        .single();

      if (res.error) {
        console.error('❌ [Road Rescue Dashboard] Error inserting rescue request:', res.error);
        var friendlyErr = getFriendlyRequestDbError(res.error);
        return { success: false, error: friendlyErr };
      }

      // Attach selected provider / external reference metadata
      if (requestData.selectedTarget && requestData.selectedTarget.type === 'verified') {
        res.data.selected_provider = Object.assign({}, requestData.selectedTarget);
        try {
          var dispatchNotes = requestData.selectedTarget.isOsmPartner && requestData.selectedTarget.osmId
            ? 'Direct driver selection via linked OpenStreetMap partner: ' + requestData.selectedTarget.name + ' (' + requestData.selectedTarget.osmId + ')'
            : 'Direct driver selection from verified provider network';
          // Call secure RPC to create dispatch assignment under strict database authorization
          var dispatchRes = await supabase.rpc('create_dispatch_assignment', {
            p_request_id: res.data.id,
            p_provider_id: requestData.selectedTarget.id,
            p_notes: dispatchNotes
          });
          if (dispatchRes.error) {
            console.error('❌ [Road Rescue Dispatch] Error creating dispatch assignment via RPC:', dispatchRes.error);
            var errMsg = dispatchRes.error.message || 'Failed to dispatch to selected provider.';
            res.data.dispatch_error = errMsg;
          } else if (dispatchRes.data && dispatchRes.data.success) {
            console.log('✅ [Road Rescue Dispatch] Direct dispatch assignment created via secure RPC:', dispatchRes.data);
            res.data.dispatch_assignment = dispatchRes.data;
          } else {
            res.data.dispatch_error = 'Unexpected response from dispatch assignment service.';
          }
        } catch (dispatchErr) {
          console.error('❌ [Road Rescue Dispatch] Exception creating dispatch assignment:', dispatchErr);
          res.data.dispatch_error = dispatchErr.message || 'Exception during provider dispatch assignment.';
        }
      } else if (requestData.selectedTarget && requestData.selectedTarget.type === 'external') {
        res.data.external_reference = Object.assign({}, requestData.selectedTarget);
      }

      // Prepend confirmed database record
      userRequests.unshift(res.data);
      renderRequestsFeed();

      // Reset captured GPS and map marker
      capturedGpsCoords = null;
      activeGeocodeSeq++;
      if (locationMarker && locationMap) {
        locationMap.removeLayer(locationMarker);
        locationMarker = null;
      }
      if (providerMarkersGroup) {
        providerMarkersGroup.clearLayers();
      }
      if (externalMarkersGroup) {
        externalMarkersGroup.clearLayers();
      }
      var mapStatus = document.getElementById('request-map-status');
      if (mapStatus) {
        mapStatus.textContent = 'Click map or drag marker';
      }

      return { success: true, data: res.data };
    } catch (err) {
      console.error('❌ [Road Rescue Dashboard] Exception creating rescue request:', err);
      return { success: false, error: err.message || 'Network error occurred while submitting rescue request.' };
    }
  }

  function saveRequest(requestData) {
    createRescueRequest(requestData);
  }

  function resetSampleRequests() {
    return [];
  }

  // Protected in-memory authenticated user session
  var currentSessionUser = null;

  function getUser() {
    // Requirement 7: Do not rely on localStorage alone as proof of login.
    // Only return logged in if there is an actively verified in-memory session.
    if (currentSessionUser && currentSessionUser.isLoggedIn) {
      return currentSessionUser;
    }
    return {
      id: null,
      name: '',
      email: '',
      role: '',
      roleDisplay: '',
      isLoggedIn: false
    };
  }

  function setUser(userData) {
    if (!userData || !userData.isLoggedIn) {
      currentSessionUser = {
        id: null,
        name: '',
        email: '',
        role: '',
        roleDisplay: '',
        isLoggedIn: false
      };
      try {
        localStorage.removeItem(STORAGE_KEYS.USER);
      } catch (e) { }
      clearVehicleState();
      clearRequestState();
    } else {
      currentSessionUser = Object.assign({}, userData);
      // Store non-sensitive cached display information
      setStoredItem(STORAGE_KEYS.USER, {
        id: userData.id,
        name: userData.name,
        email: userData.email,
        role: userData.role || 'driver',
        roleDisplay: userData.roleDisplay || (userData.role === 'admin' ? 'Administrator' : userData.role === 'provider' ? 'Service Provider' : 'Driver Member'),
        isLoggedIn: true
      });
      // Load user vehicle & rescue requests from Supabase asynchronously
      if (userData.id) {
        loadUserVehicle();
        loadUserRequests();
      }
    }
    updateHeaderAuthState();

    var curHash = (window.location.hash || '').toLowerCase();
    if (curHash.indexOf('dashboard') !== -1) {
      renderDashboard();
    } else if (curHash.indexOf('dispatches') !== -1 && window.RoadRescue.provider && typeof window.RoadRescue.provider.initProviderDispatches === 'function') {
      window.RoadRescue.provider.initProviderDispatches();
    }

    // If currently viewing provider-apply or admin-applications, refresh application view with authenticated session
    if (curHash.indexOf('provider-apply') !== -1 && window.RoadRescue.provider && typeof window.RoadRescue.provider.initProviderApplyPage === 'function') {
      window.RoadRescue.provider.initProviderApplyPage();
    }
    if (curHash.indexOf('admin-applications') !== -1 && window.RoadRescue.provider && typeof window.RoadRescue.provider.initAdminApplicationsPage === 'function') {
      window.RoadRescue.provider.initAdminApplicationsPage();
    }
  }

  // ── Header Auth Sync ──────────────────────────────────────────

  function updateHeaderAuthState() {
    var user = getUser();
    var headerAuth = document.getElementById('header-auth');
    var userMenu = document.getElementById('user-menu');
    var userMenuName = document.getElementById('user-menu-name');
    var userMenuRole = document.getElementById('user-menu-role');
    var userAvatar = document.getElementById('user-avatar');
    var adminMenuItems = document.querySelectorAll('.admin-only-item, #user-menu-admin-item');
    var providerMenuItems = document.querySelectorAll('.provider-only-item, #user-menu-provider-dispatches-item');

    if (user && user.isLoggedIn) {
      if (headerAuth) headerAuth.classList.add('hidden');
      if (userMenu) userMenu.classList.remove('hidden');
      if (userMenuName) userMenuName.textContent = user.name || user.email || 'Driver';
      if (userMenuRole) userMenuRole.textContent = user.roleDisplay || (user.role ? (user.role.charAt(0).toUpperCase() + user.role.slice(1)) : 'Driver Member');
      if (userAvatar) userAvatar.textContent = (user.name ? user.name.charAt(0) : (user.email ? user.email.charAt(0) : 'D')).toUpperCase();

      // Show/hide admin specific navigation items based on verified role
      if (user.role === 'admin') {
        adminMenuItems.forEach(function (el) { el.classList.remove('hidden'); });
      } else {
        adminMenuItems.forEach(function (el) { el.classList.add('hidden'); });
      }

      // Show/hide provider specific navigation items based on verified role
      if (user.role === 'provider') {
        providerMenuItems.forEach(function (el) { el.classList.remove('hidden'); });
      } else {
        providerMenuItems.forEach(function (el) { el.classList.add('hidden'); });
      }
    } else {
      if (headerAuth) headerAuth.classList.remove('hidden');
      if (userMenu) userMenu.classList.add('hidden');
      adminMenuItems.forEach(function (el) { el.classList.add('hidden'); });
      providerMenuItems.forEach(function (el) { el.classList.add('hidden'); });
    }
  }

  // ── Date Formatting ───────────────────────────────────────────

  function formatRelativeTime(isoString) {
    try {
      var date = new Date(isoString);
      var now = new Date();
      var diffMs = now - date;
      var diffMins = Math.floor(diffMs / 60000);
      var diffHours = Math.floor(diffMins / 60);
      var diffDays = Math.floor(diffHours / 24);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return diffMins + ' min' + (diffMins > 1 ? 's' : '') + ' ago';
      if (diffHours < 24) return diffHours + ' hr' + (diffHours > 1 ? 's' : '') + ' ago';
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return diffDays + ' days ago';
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return 'Recently';
    }
  }

  // ── Status Badge Styler ───────────────────────────────────────

  function formatFullDateTime(isoString) {
    if (!isoString) return '—';
    try {
      var d = new Date(isoString);
      if (isNaN(d.getTime())) return isoString;
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }) + ' • ' + d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return isoString;
    }
  }

  // ── Status Badge Styler ───────────────────────────────────────

  function getStatusBadge(status) {
    var s = (status || '').toLowerCase();
    if (s === 'submitted') {
      return '<span class="badge badge-status-submitted" title="Status: Submitted — Dispatching assistance">Submitted</span>';
    }
    if (s === 'assigned') {
      return '<span class="badge badge-status-assigned" title="Status: Assigned — Provider allocated">Assigned</span>';
    }
    if (s === 'en route' || s === 'enroute') {
      return '<span class="badge badge-status-enroute" title="Status: En Route — Unit in transit to site">En Route</span>';
    }
    if (s === 'resolved') {
      return '<span class="badge badge-status-resolved" title="Status: Resolved — Assistance complete">Resolved</span>';
    }
    if (s === 'cancelled') {
      return '<span class="badge badge-status-cancelled" title="Status: Cancelled">Cancelled</span>';
    }
    return '<span class="badge badge-neutral">' + escapeHtml(status) + '</span>';
  }

  // ── Dashboard Renderer ────────────────────────────────────────

  var currentFilter = 'all';

  function renderVehicleCard() {
    var vehicle = getVehicle();
    var vModelElem = document.getElementById('dashboard-vehicle-model');
    var vTypeElem = document.getElementById('dashboard-vehicle-type');
    var vRegElem = document.getElementById('dashboard-vehicle-reg');
    var editBtn = document.getElementById('btn-edit-vehicle');
    var coverageBadge = document.getElementById('dashboard-vehicle-coverage');

    if (vehicle.isRegistered) {
      if (vModelElem) vModelElem.textContent = vehicle.model || 'Unknown Model';
      if (vTypeElem) vTypeElem.textContent = vehicle.type || 'Vehicle';
      if (vRegElem) vRegElem.textContent = vehicle.regNumber || 'Not Registered';
      if (editBtn) {
        editBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg> Edit Vehicle';
        editBtn.setAttribute('aria-label', 'Edit vehicle information');
      }
      if (coverageBadge) {
        coverageBadge.className = 'badge badge-success';
        coverageBadge.textContent = 'Active (Supabase)';
      }
    } else {
      if (vModelElem) vModelElem.textContent = 'No vehicle registered yet';
      if (vTypeElem) vTypeElem.textContent = '—';
      if (vRegElem) vRegElem.textContent = '—';
      if (editBtn) {
        editBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Register Vehicle';
        editBtn.setAttribute('aria-label', 'Register a new vehicle');
      }
      if (coverageBadge) {
        coverageBadge.className = 'badge badge-neutral';
        coverageBadge.textContent = 'Pending Setup';
      }
    }
  }

  function renderDashboard(filter) {
    if (filter) currentFilter = filter;

    var user = getUser();

    // 1. Welcome user info
    var welcomeHeading = document.getElementById('dashboard-welcome-heading');
    if (welcomeHeading) {
      welcomeHeading.textContent = 'Welcome back, ' + (user.name || 'Driver') + ' 👋';
    }

    // 2. Active Vehicle Card
    renderVehicleCard();

    // Trigger vehicle fetch if logged in and not yet loaded for this user
    if (user.isLoggedIn && user.id && lastLoadedUserId !== user.id) {
      loadUserVehicle();
    }

    // 3. Render Requests Feed
    renderRequestsFeed();

    // Trigger requests fetch if logged in
    if (user.isLoggedIn && user.id) {
      loadUserRequests();
    }
  }

  function renderHistory(filter) {
    if (filter) currentFilter = filter;
    renderRequestsFeed();
    var user = getUser();
    if (user.isLoggedIn && user.id) {
      loadUserRequests(true);
      setupRequestsRealtimeAndPolling(user.id);
    }
  }

  function renderRequestsFeed() {
    // 1. Filter Requests
    var all = getRequests();
    var filtered = all.slice();
    if (currentFilter !== 'all') {
      filtered = filtered.filter(function (r) {
        return (r.status || '').toLowerCase() === currentFilter.toLowerCase();
      });
    }

    // 2. Update Filter Pill Active States across both dashboard and history
    document.querySelectorAll('.filter-pill[data-filter]').forEach(function (pill) {
      if (pill.getAttribute('data-filter') === currentFilter) {
        pill.classList.add('active');
        pill.setAttribute('aria-pressed', 'true');
      } else {
        pill.classList.remove('active');
        pill.setAttribute('aria-pressed', 'false');
      }
    });

    // 3. Render to both Dashboard Feed and History Feed containers
    var feedContainer = document.getElementById('dashboard-requests-feed');
    var historyContainer = document.getElementById('history-requests-feed');
    var targetContainers = [feedContainer, historyContainer].filter(Boolean);
    if (targetContainers.length === 0) return;

    if (filtered.length === 0) {
      var emptyHtml =
        '<div class="card card-solid animate-fade-in" style="text-align: center; padding: var(--space-8);">' +
        '<div style="font-size: 36px; margin-bottom: var(--space-2);">📋</div>' +
        '<h3 style="font-size: var(--text-base); margin-bottom: var(--space-2); color: var(--color-text-primary);">No ' + (currentFilter !== 'all' ? escapeHtml(currentFilter) : '') + ' requests found</h3>' +
        '<p style="font-size: var(--text-sm); color: var(--color-text-muted); margin-bottom: var(--space-4); max-width: 440px; margin-left: auto; margin-right: auto;">' +
        (currentFilter !== 'all' ? 'Try switching filter tabs above or submit a new roadside assistance ticket.' : 'You have not submitted any roadside assistance requests yet. When you submit a request, its live status will appear here.') +
        '</p>' +
        '<a href="#/request" class="btn btn-primary btn-sm">' +
        '+ Request Emergency Help' +
        '</a>' +
        '</div>';
      targetContainers.forEach(function (c) { c.innerHTML = emptyHtml; });
      return;
    }

    var html = '';
    filtered.forEach(function (req) {
      var ticketNumber = req.request_number || ('RR-' + (req.id ? req.id.substring(0, 8).toUpperCase() : 'UNKNOWN'));
      var serviceName = SERVICE_NAMES[req.service_type] || req.service_type || req.serviceName || 'Roadside Assistance';
      var vModel = req.vehicle_model || req.vehicleModel || 'Vehicle';
      var vReg = req.registration_number || req.regNumber || 'Unregistered';
      var loc = req.location_address || req.location || 'Unknown Location';
      var timeDisplay = formatRelativeTime(req.created_at || req.createdAt);
      var gpsTag = (req.latitude && req.longitude)
        ? '<span class="badge badge-accent" style="font-size: 10px; margin-left: var(--space-2);">GPS Verified</span>'
        : '';

      // Assigned provider or directed provider banner
      var providerBanner = '';
      if (req.assigned_provider && req.assigned_provider.name) {
        var etaText = req.assigned_dispatch && req.assigned_dispatch.estimated_arrival_minutes
          ? ' • ETA: ~' + req.assigned_dispatch.estimated_arrival_minutes + ' mins'
          : '';
        providerBanner =
          '<div class="assigned-provider-box" style="margin: var(--space-2) 0; padding: var(--space-3);">' +
          '<div class="assigned-provider-details">' +
          '<div class="assigned-provider-avatar" style="width: 32px; height: 32px; font-size: 14px;">🔧</div>' +
          '<div class="assigned-provider-info">' +
          '<h4 style="font-size: 13px;">' + escapeHtml(req.assigned_provider.name) + ' <span class="badge badge-success" style="font-size: 9px; padding: 2px 6px;">Unit Assigned</span></h4>' +
          '<p style="font-size: 11px;">Rating: ⭐ ' + (req.assigned_provider.rating ? Number(req.assigned_provider.rating).toFixed(1) : '5.0') + etaText + '</p>' +
          '</div>' +
          '</div>' +
          (req.assigned_provider.phone ? '<a href="tel:' + escapeHtml(req.assigned_provider.phone) + '" class="btn btn-outline btn-sm" style="font-size: 11px; padding: 3px 10px;">Call Unit</a>' : '') +
          '</div>';
      } else if (req.declined_dispatches && req.declined_dispatches.length > 0) {
        var lastDeclined = req.declined_dispatches[req.declined_dispatches.length - 1];
        var provName = lastDeclined.service_providers ? lastDeclined.service_providers.name : 'Assigned Provider';
        var refusalReason = lastDeclined.notes || 'Unavailable to accept dispatch';
        providerBanner =
          '<div class="driver-declined-alert-box">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
          '<div class="driver-declined-alert-content">' +
          '<strong>Provider Declined Dispatch:</strong> ' + escapeHtml(provName) + ' was unable to accept this request: "' + escapeHtml(refusalReason) + '".' +
          '<div style="font-size: 10px; color: var(--color-text-muted); margin-top: 2px;">Your rescue ticket remains open in <strong>Submitted</strong> status awaiting an available provider.</div>' +
          '</div>' +
          '</div>';
      } else if (req.selected_provider && req.selected_provider.name) {
        var osmPartnerNote = req.selected_provider.isOsmPartner ? ' (OSM Partner)' : '';
        providerBanner =
          '<div class="request-directed-badge verified">' +
          '<span class="verified-indicator-dot"></span>' +
          '<span><strong>Directed Provider:</strong> ' + escapeHtml(req.selected_provider.name) + osmPartnerNote + ' <em style="font-size:10px; opacity:0.85;">(Awaiting dispatch accept)</em></span>' +
          '</div>';
      } else if (req.external_reference && req.external_reference.name) {
        providerBanner =
          '<div class="request-directed-badge external">' +
          '<span class="external-indicator-dot"></span>' +
          '<span><strong>External Business Ref:</strong> ' + escapeHtml(req.external_reference.name) + ' <em style="font-size:10px; opacity:0.85;">(Direct Contact Log)</em></span>' +
          '</div>';
      } else {
        var rawDesc = req.description || '';
        var osmPartnerMatch = rawDesc.match(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):\s*([^(\]\n]+)(?:\s*\((?:Station:[^)]+)\))?(?:\s*\[OSM:[^\]]+\])?\]/i);
        var verifiedMatch = rawDesc.match(/\[Directed to Verified Provider:\s*([^(\]\n]+)(?:\s*\(ID:\s*([^\)]+)\))?\]/);
        var externalMatch = rawDesc.match(/\[External Business Reference:\s*([^(\]\n]+)(?:\s*\((?:Not dispatched in-app)\))?\]/);
        if (osmPartnerMatch) {
          providerBanner =
            '<div class="request-directed-badge verified">' +
            '<span class="verified-indicator-dot"></span>' +
            '<span><strong>Directed Partner (OSM):</strong> ' + escapeHtml(osmPartnerMatch[1].trim()) + ' <em style="font-size:10px; opacity:0.85;">(Awaiting dispatch accept)</em></span>' +
            '</div>';
        } else if (verifiedMatch) {
          providerBanner =
            '<div class="request-directed-badge verified">' +
            '<span class="verified-indicator-dot"></span>' +
            '<span><strong>Directed Provider:</strong> ' + escapeHtml(verifiedMatch[1].trim()) + '</span>' +
            '</div>';
        } else if (externalMatch) {
          providerBanner =
            '<div class="request-directed-badge external">' +
            '<span class="external-indicator-dot"></span>' +
            '<span><strong>External Business Ref:</strong> ' + escapeHtml(externalMatch[1].trim()) + ' <em style="font-size:10px; opacity:0.85;">(Direct Contact Log)</em></span>' +
            '</div>';
        }
      }

      var rawCleanNotes = (req.description || '')
        .replace(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):[^\]]+\]/g, '')
        .replace(/\[Directed to Verified Provider:[^\]]+\]/g, '')
        .replace(/\[External Business Reference:[^\]]+\]/g, '')
        .trim();

      var isSub = (req.status || '').toLowerCase() === 'submitted';
      var cancelBtnHtml = isSub
        ? '<button type="button" class="btn btn-ghost btn-sm btn-quick-cancel" data-request-id="' + req.id + '" style="color: var(--color-danger-400); font-size: 12px;">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px;"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>' +
        'Cancel' +
        '</button>'
        : '';

      html +=
        '<div class="request-card animate-fade-in" id="request-item-' + req.id + '">' +
        '<div class="request-card-header">' +
        '<div>' +
        '<div style="display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-1);">' +
        '<span class="request-id-badge">#' + escapeHtml(ticketNumber) + '</span>' +
        gpsTag +
        '</div>' +
        '<h3 style="font-size: var(--text-base); font-weight: 700; margin: 0; color: var(--color-text-primary);">' +
        escapeHtml(serviceName) +
        '</h3>' +
        '</div>' +
        '<div style="text-align: right;">' +
        getStatusBadge(req.status) +
        '<div style="font-size: var(--text-xs); color: var(--color-text-muted); margin-top: var(--space-1);">' +
        timeDisplay +
        '</div>' +
        '</div>' +
        '</div>' +

        '<div class="request-meta-grid">' +
        '<div class="request-meta-item">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1 .4-1 1v7c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>' +
        '<span><strong>Vehicle:</strong> ' + escapeHtml(vModel) + ' (' + escapeHtml(vReg) + ')</span>' +
        '</div>' +
        '<div class="request-meta-item">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' +
        '<span><strong>Location:</strong> ' + escapeHtml(loc) + '</span>' +
        '</div>' +
        '</div>' +

        providerBanner +

        (rawCleanNotes
          ? '<div style="font-size: var(--text-xs); color: var(--color-text-secondary); line-height: 1.5; margin-top: var(--space-2);">' +
          '<strong>Problem Notes:</strong> ' + escapeHtml(rawCleanNotes) +
          '</div>'
          : '') +

        '<div class="request-card-actions">' +
        '<button type="button" class="btn btn-outline btn-sm btn-track-request" data-request-id="' + req.id + '" style="font-size: 12px;">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 5px;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' +
        'Track Status & Details' +
        '</button>' +
        cancelBtnHtml +
        '</div>' +
        '</div>';
    });

    targetContainers.forEach(function (c) { c.innerHTML = html; });
  }

  // ── Request Details & Tracking Modal Logic ───────────────────

  function renderModalRequestDetails(req, forceTimelineRefresh) {
    if (!req) return;

    var ticketNumber = req.request_number || ('RR-' + (req.id ? req.id.substring(0, 8).toUpperCase() : 'UNKNOWN'));
    var serviceName = SERVICE_NAMES[req.service_type] || req.service_type || req.serviceName || 'Roadside Assistance';
    var vModel = req.vehicle_model || req.vehicleModel || 'Vehicle';
    var vReg = req.registration_number || req.regNumber || 'Unregistered';
    var loc = req.location_address || req.location || 'Unknown Location';
    var cleanNotes = (req.description || '')
      .replace(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):[^\]]+\]/g, '')
      .replace(/\[Directed to Verified Provider:[^\]]+\]/g, '')
      .replace(/\[External Business Reference:[^\]]+\]/g, '')
      .trim();

    // 1. Header elements
    var ticketBadge = document.getElementById('track-modal-ticket-badge');
    var statusBadge = document.getElementById('track-modal-status-badge');
    var serviceHeading = document.getElementById('track-modal-service-name');
    var timeElem = document.getElementById('track-modal-time-display');
    var vehicleElem = document.getElementById('track-modal-vehicle');
    var locationElem = document.getElementById('track-modal-location');
    var notesElem = document.getElementById('track-modal-notes');
    var cancelBtn = document.getElementById('btn-cancel-active-request');

    if (ticketBadge) ticketBadge.textContent = '#' + ticketNumber;
    if (statusBadge) statusBadge.innerHTML = getStatusBadge(req.status);
    if (serviceHeading) serviceHeading.textContent = serviceName;
    if (timeElem) timeElem.textContent = formatFullDateTime(req.created_at || req.createdAt);
    if (vehicleElem) vehicleElem.innerHTML = '<strong>Vehicle:</strong> ' + escapeHtml(vModel) + ' (' + escapeHtml(vReg) + ')';
    if (locationElem) {
      var mapLink = (req.latitude && req.longitude)
        ? ' <a href="https://www.google.com/maps?q=' + req.latitude + ',' + req.longitude + '" target="_blank" rel="noopener noreferrer" style="color: var(--color-primary-400); text-decoration: underline; font-size: 11px; margin-left: 4px;">View Map ↗</a>'
        : '';
      locationElem.innerHTML = '<strong>Location:</strong> ' + escapeHtml(loc) + mapLink;
    }
    if (notesElem) notesElem.textContent = cleanNotes || 'No additional notes provided.';

    // Cancel Button Visibility: Drivers can cancel their request ONLY while in 'Submitted' status
    if (cancelBtn) {
      if ((req.status || '').toLowerCase() === 'submitted') {
        cancelBtn.style.display = 'inline-flex';
        cancelBtn.setAttribute('data-request-id', req.id);
      } else {
        cancelBtn.style.display = 'none';
      }
    }

    // 2. Lifecycle Stepper Progress Indicator
    var stepperContainer = document.getElementById('track-modal-stepper-container');
    if (stepperContainer) {
      var s = (req.status || '').toLowerCase();
      if (s === 'cancelled') {
        stepperContainer.innerHTML =
          '<div class="request-cancelled-banner">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0;"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>' +
          '<div>' +
          '<strong>Rescue Request Cancelled</strong>' +
          '<div style="font-size: 12px; opacity: 0.9;">This roadside assistance ticket was cancelled and is no longer being dispatched.</div>' +
          '</div>' +
          '</div>' +
          '<div class="request-stepper" style="max-width: 420px; margin-left: auto; margin-right: auto;">' +
          '<div class="stepper-step completed">' +
          '<div class="stepper-node">✓</div>' +
          '<div class="stepper-label">Submitted</div>' +
          '</div>' +
          '<div class="stepper-step cancelled">' +
          '<div class="stepper-node">✕</div>' +
          '<div class="stepper-label" style="color: var(--color-danger-400);">Cancelled</div>' +
          '</div>' +
          '</div>';
      } else {
        var steps = ['Submitted', 'Assigned', 'En Route', 'Resolved'];
        var stepIndex = 0;
        if (s === 'assigned') stepIndex = 1;
        else if (s === 'en route' || s === 'enroute') stepIndex = 2;
        else if (s === 'resolved') stepIndex = 3;

        var progressPct = Math.round((stepIndex / 3) * 100);

        var stepsHtml = '';
        steps.forEach(function (stepName, idx) {
          var stepClass = '';
          var iconContent = idx + 1;
          if (idx < stepIndex) {
            stepClass = 'completed';
            iconContent = '✓';
          } else if (idx === stepIndex) {
            stepClass = 'active';
            iconContent = (idx + 1);
          }
          stepsHtml +=
            '<div class="stepper-step ' + stepClass + '">' +
            '<div class="stepper-node">' + iconContent + '</div>' +
            '<div class="stepper-label">' + stepName + '</div>' +
            '</div>';
        });

        stepperContainer.innerHTML =
          '<div class="request-stepper">' +
          '<div class="stepper-progress-fill" style="width: ' + progressPct + '%;"></div>' +
          stepsHtml +
          '</div>';
      }
    }

    // 3. Assigned Provider Section
    var providerContainer = document.getElementById('track-modal-provider-container');
    if (providerContainer) {
      if (req.assigned_provider && req.assigned_provider.name) {
        var p = req.assigned_provider;
        var osmShopNameMatch = null;
        if (req.selected_provider && req.selected_provider.isOsmPartner && req.selected_provider.name) {
          osmShopNameMatch = req.selected_provider.name;
        } else if (req.description) {
          var m = req.description.match(/\[Directed to Linked (?:Road Rescue Partner|OSM Partner):\s*([^(\]\n]+)/i);
          if (m && m[1]) osmShopNameMatch = m[1].trim();
        }
        var osmShopBadge = osmShopNameMatch ? ' <span class="badge badge-partner" style="font-size: 10px; margin-left: 4px;">🗺️ OSM: ' + escapeHtml(osmShopNameMatch) + '</span>' : '';
        var etaStr = req.assigned_dispatch && req.assigned_dispatch.estimated_arrival_minutes
          ? 'Estimated Arrival: ~' + req.assigned_dispatch.estimated_arrival_minutes + ' minutes'
          : 'En Route to Breakdown Location';
        providerContainer.innerHTML =
          '<div class="assigned-provider-box">' +
          '<div class="assigned-provider-details">' +
          '<div class="assigned-provider-avatar">🔧</div>' +
          '<div class="assigned-provider-info">' +
          '<h4>' + escapeHtml(p.name) + osmShopBadge + ' <span class="badge badge-success" style="font-size: 10px;">Assigned Unit</span></h4>' +
          '<p style="font-size: 12px; color: var(--color-text-secondary);">' +
          'Rating: ⭐ ' + (p.rating ? Number(p.rating).toFixed(1) : '5.0') + ' • ' + etaStr +
          '</p>' +
          (p.address ? '<p style="font-size: 11px; color: var(--color-text-muted); margin-top: 2px;">Base: ' + escapeHtml(p.address) + '</p>' : '') +
          '</div>' +
          '</div>' +
          '<div class="assigned-provider-actions">' +
          (p.phone ? '<a href="tel:' + escapeHtml(p.phone) + '" class="btn btn-primary btn-sm"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 5px;"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>Call ' + escapeHtml(p.phone) + '</a>' : '') +
          '</div>' +
          '</div>';
      } else if (req.declined_dispatches && req.declined_dispatches.length > 0) {
        var lastDeclined = req.declined_dispatches[req.declined_dispatches.length - 1];
        var provName = lastDeclined.service_providers ? lastDeclined.service_providers.name : 'Assigned Provider';
        var refusalReason = lastDeclined.notes || 'Unavailable to accept dispatch';
        providerContainer.innerHTML =
          '<div class="driver-declined-alert-box mb-4">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
          '<div class="driver-declined-alert-content">' +
          '<strong style="font-size: 13px;">Provider Declined Request:</strong><br>' +
          '<span style="font-size: 12px;">' + escapeHtml(provName) + ' was unable to accept this dispatch: "' + escapeHtml(refusalReason) + '".</span>' +
          '<div style="font-size: 11px; color: var(--color-text-muted); margin-top: 4px;">Ticket status remains <strong>Submitted</strong>. Our system will not silently reassign without your notice.</div>' +
          '</div>' +
          '</div>';
      } else if (req.selected_provider && req.selected_provider.name) {
        var isOsm = !!req.selected_provider.isOsmPartner;
        providerContainer.innerHTML =
          '<div class="assigned-provider-box" style="border-style: dashed;">' +
          '<div class="assigned-provider-details">' +
          '<div class="assigned-provider-avatar" style="background: rgba(245, 158, 11, 0.15); color: #fbbf24;">' + (isOsm ? '🗺️' : '📍') + '</div>' +
          '<div class="assigned-provider-info">' +
          '<h4>' + escapeHtml(req.selected_provider.name) + ' <span class="badge badge-warning" style="font-size: 10px;">' + (isOsm ? 'OSM Linked Partner' : 'Direct Driver Selection') + '</span></h4>' +
          '<p style="font-size: 12px; color: var(--color-text-secondary);">' +
          (isOsm
            ? 'Request routed directly to selected OpenStreetMap partner' + (req.selected_provider.providerName ? ' (Station: ' + escapeHtml(req.selected_provider.providerName) + ')' : '') + '. Awaiting unit acceptance.'
            : 'Request routed directly to selected verified provider. Awaiting unit acceptance.') +
          '</p>' +
          '</div>' +
          '</div>' +
          (req.selected_provider.phone ? '<a href="tel:' + escapeHtml(req.selected_provider.phone) + '" class="btn btn-outline btn-sm">Direct Contact</a>' : '') +
          '</div>';
      } else if ((req.status || '').toLowerCase() === 'submitted') {
        providerContainer.innerHTML =
          '<div class="card card-solid mb-4" style="background: rgba(14, 165, 233, 0.05); border: 1px dashed rgba(14, 165, 233, 0.3); padding: var(--space-4);">' +
          '<div style="display: flex; align-items: center; gap: var(--space-3);">' +
          '<div class="realtime-pulse-dot" style="flex-shrink: 0;"></div>' +
          '<div>' +
          '<h5 style="font-size: 13px; margin: 0 0 2px; color: var(--color-text-primary);">Awaiting Provider Dispatch</h5>' +
          '<p style="font-size: 11px; color: var(--color-text-muted); margin: 0;">' +
          'Your request is queued. When an emergency roadside provider accepts the ticket, their details and live ETA will appear here automatically.' +
          '</p>' +
          '</div>' +
          '</div>' +
          '</div>';
      } else {
        providerContainer.innerHTML = '';
      }
    }

    // 4. Chronological Status History from request_status_history table
    loadRequestStatusHistory(req.id, forceTimelineRefresh);
  }

  async function loadRequestStatusHistory(requestId, forceRefresh) {
    var timelineFeed = document.getElementById('track-modal-timeline-feed');
    if (!timelineFeed) return;

    timelineFeed.innerHTML =
      '<div class="tracking-skeleton">' +
      '<div class="skeleton-bar" style="width: 60%;"></div>' +
      '<div class="skeleton-bar" style="width: 80%;"></div>' +
      '<div class="skeleton-bar" style="width: 40%;"></div>' +
      '</div>';

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      timelineFeed.innerHTML = '<p style="font-size: 12px; color: var(--color-text-muted);">Database client unavailable to load audit history.</p>';
      return;
    }

    try {
      var res = await supabase
        .from('request_status_history')
        .select('id, request_id, old_status, new_status, changed_by, notes, created_at')
        .eq('request_id', requestId)
        .order('created_at', { ascending: true });

      if (res.error) {
        console.error('❌ [Road Rescue Tracking] Error loading request_status_history:', res.error);
        timelineFeed.innerHTML =
          '<div style="padding: var(--space-3); font-size: 12px; color: var(--color-danger-400);">' +
          'Failed to load audit history: ' + escapeHtml(res.error.message || 'Permission denied') +
          ' <button type="button" class="btn btn-ghost btn-sm" onclick="window.RoadRescue.dashboard.openRequestDetailsModal(\'' + requestId + '\', true)" style="margin-left: 6px;">Retry</button>' +
          '</div>';
        return;
      }

      var records = res.data || [];
      if (records.length === 0) {
        // Fallback initial entry
        records = [{
          id: 'initial',
          new_status: 'Submitted',
          old_status: null,
          notes: 'Initial rescue request logged into dispatch queue.',
          created_at: new Date().toISOString()
        }];
      }

      var timelineHtml = '<div class="status-timeline">';
      records.forEach(function (item, idx) {
        var termClass = '';
        var statusLower = (item.new_status || '').toLowerCase();
        if (statusLower === 'resolved') termClass = 'terminal-resolved';
        else if (statusLower === 'cancelled') termClass = 'terminal-cancelled';

        var titleDisplay = item.old_status
          ? escapeHtml(item.old_status) + ' → ' + escapeHtml(item.new_status)
          : escapeHtml(item.new_status || 'Submitted');

        timelineHtml +=
          '<div class="timeline-item ' + termClass + '">' +
          '<div class="timeline-dot"></div>' +
          '<div class="timeline-content">' +
          '<div class="timeline-header">' +
          '<span class="timeline-title">' +
          getStatusBadge(item.new_status) +
          '<span style="font-size: 12px; font-weight: 600; color: var(--color-text-secondary);">' + titleDisplay + '</span>' +
          '</span>' +
          '<span class="timeline-time">' + formatFullDateTime(item.created_at) + '</span>' +
          '</div>' +
          (item.notes ? '<p class="timeline-notes">' + escapeHtml(item.notes) + '</p>' : '') +
          '</div>' +
          '</div>';
      });
      timelineHtml += '</div>';

      timelineFeed.innerHTML = timelineHtml;
    } catch (err) {
      console.error('❌ [Road Rescue Tracking] Exception loading request_status_history:', err);
      timelineFeed.innerHTML = '<p style="font-size: 12px; color: var(--color-text-muted);">Error fetching incident audit timeline.</p>';
    }
  }

  function openRequestDetailsModal(requestId, forceRefresh) {
    if (!requestId) return;
    activeTrackingModalRequestId = requestId;

    function triggerModalOpen() {
      var openFn = (window.RoadRescue.modal && (window.RoadRescue.modal.open || window.RoadRescue.modal.openModal)) || window.openModal;
      if (typeof openFn === 'function') {
        openFn('request-details-modal');
      } else {
        var m = document.getElementById('request-details-modal');
        if (m) {
          m.classList.add('active');
          m.setAttribute('aria-hidden', 'false');
          document.body.style.overflow = 'hidden';
        }
      }
    }

    var req = userRequests.find(function (r) { return r.id === requestId; });
    if (req) {
      renderModalRequestDetails(req, forceRefresh);
      triggerModalOpen();
    } else {
      // If request not in cache, load from Supabase directly
      var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
      if (supabase) {
        supabase
          .from('rescue_requests')
          .select('id, request_number, user_id, vehicle_id, vehicle_type, vehicle_model, registration_number, service_type, location_address, latitude, longitude, description, status, created_at, updated_at')
          .eq('id', requestId)
          .single()
          .then(function (res) {
            if (res.data) {
              renderModalRequestDetails(res.data, forceRefresh);
              triggerModalOpen();
            }
          });
      }
    }
  }

  async function cancelRescueRequest(requestId) {
    var user = getUser();
    if (!user || !user.isLoggedIn || !user.id) {
      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'Sign In Required',
          message: 'Please sign in to cancel your rescue request.',
          type: 'error'
        });
      }
      return { success: false, error: 'Not authenticated' };
    }

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      return { success: false, error: 'Supabase client not available' };
    }

    try {
      var res = await supabase
        .from('rescue_requests')
        .update({ status: 'Cancelled' })
        .eq('id', requestId)
        .eq('user_id', user.id)
        .select()
        .single();

      if (res.error) {
        console.error('❌ [Road Rescue Tracking] Error cancelling request:', res.error);
        var friendlyErr = res.error.message || 'Database error occurred while cancelling request.';
        if (res.error.code === 'P0001' || friendlyErr.indexOf('Submitted') !== -1) {
          friendlyErr = 'Requests can only be cancelled while in Submitted status.';
        }
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Cancellation Rejected',
            message: friendlyErr,
            type: 'error',
            duration: 5000
          });
        }
        return { success: false, error: friendlyErr };
      }

      var updated = res.data;
      var idx = userRequests.findIndex(function (r) { return r.id === requestId; });
      if (idx !== -1) {
        userRequests[idx].status = 'Cancelled';
      }

      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'Request Cancelled',
          message: 'Rescue request #' + (updated.request_number || 'TICKET') + ' was cancelled.',
          type: 'info',
          duration: 4000
        });
      }

      renderRequestsFeed();
      if (activeTrackingModalRequestId === requestId) {
        renderModalRequestDetails(updated, true);
      }

      return { success: true, data: updated };
    } catch (err) {
      console.error('❌ [Road Rescue Tracking] Exception cancelling request:', err);
      return { success: false, error: err.message };
    }
  }

  // ── Vehicle Edit Modal ────────────────────────────────────────

  function initVehicleModal() {
    var modal = document.getElementById('vehicle-modal');
    var form = document.getElementById('vehicle-edit-form');
    var openBtn = document.getElementById('btn-edit-vehicle');
    var alertContainer = document.getElementById('vehicle-modal-alert');
    var submitBtn = document.getElementById('btn-save-vehicle');
    var submitText = document.getElementById('btn-save-vehicle-text');
    var modalTitle = document.getElementById('vehicle-modal-title');

    function hideModalAlert() {
      if (alertContainer) {
        alertContainer.innerHTML = '';
        alertContainer.classList.add('hidden');
      }
    }

    function showModalAlert(message) {
      if (!alertContainer) return;
      alertContainer.innerHTML =
        '<div class="form-alert-banner error" role="alert">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
        '<div>' +
        '<strong>Save Failed</strong><br>' +
        escapeHtml(message) +
        '</div>' +
        '</div>';
      alertContainer.classList.remove('hidden');
    }

    if (openBtn) {
      openBtn.addEventListener('click', function (e) {
        e.preventDefault();
        hideModalAlert();
        var vehicle = getVehicle();
        var typeInput = document.getElementById('edit-vehicle-type');
        var modelInput = document.getElementById('edit-vehicle-model');
        var regInput = document.getElementById('edit-vehicle-reg');

        if (modalTitle) {
          modalTitle.textContent = vehicle.isRegistered ? 'Edit Registered Vehicle' : 'Register Vehicle Details';
        }

        if (typeInput) typeInput.value = vehicle.type || 'SUV';
        if (modelInput) modelInput.value = vehicle.model || '';
        if (regInput) regInput.value = vehicle.regNumber || '';

        if (window.RoadRescue.modal) {
          window.RoadRescue.modal.open('vehicle-modal', openBtn);
        }
      });
    }

    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        hideModalAlert();

        var typeInput = document.getElementById('edit-vehicle-type');
        var modelInput = document.getElementById('edit-vehicle-model');
        var regInput = document.getElementById('edit-vehicle-reg');

        var modelVal = modelInput ? modelInput.value.trim() : '';
        var regVal = regInput ? regInput.value.trim() : '';
        var typeVal = typeInput ? typeInput.value : 'SUV';

        if (!modelVal || !regVal) {
          showModalAlert('Vehicle model and registration number are required.');
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        if (submitText) submitText.textContent = 'Saving to database...';

        var result = await saveUserVehicle({
          type: typeVal,
          model: modelVal,
          regNumber: regVal
        });

        if (submitBtn) submitBtn.disabled = false;
        if (submitText) submitText.textContent = 'Save Vehicle Details';

        if (!result.success) {
          showModalAlert(result.error);
          return;
        }

        if (window.RoadRescue.modal) {
          window.RoadRescue.modal.close('vehicle-modal');
        }

        renderDashboard();

        // Also update request form inputs if visible
        var reqType = document.getElementById('request-vehicle-type');
        var reqModel = document.getElementById('request-vehicle-model');
        var reqReg = document.getElementById('request-vehicle-reg');
        if (reqType) reqType.value = result.data.vehicle_type;
        if (reqModel) reqModel.value = result.data.model;
        if (reqReg) reqReg.value = result.data.registration_number;

        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Vehicle Saved',
            message: 'Vehicle details saved successfully to your Road Rescue account in Supabase.',
            type: 'success',
            duration: 5000
          });
        }
      });
    }
  }

  // ── Rescue Request Form & Interactive Location Map ────────────

  // Active Rescue Request Location State & Interactive Leaflet Map (Phase 3)
  var capturedGpsCoords = null; // { latitude: number, longitude: number } | null
  var locationMap = null;
  var locationMarker = null;
  var activeGeocodeSeq = 0;

  // Forward Geocoding Location Search State (OpenStreetMap Nominatim)
  var activeSearchSeq = 0;
  var searchDebounceTimer = null;
  var currentSearchSuggestions = [];
  var selectedSuggestionIndex = -1;

  // Nearby Service Providers & Real-World Discovery State (OSM Overpass API)
  var nearbyRadiusKm = 15;
  var providerMarkersGroup = null;
  var externalMarkersGroup = null;
  var activeProvidersQuerySeq = 0;

  // Selected Provider or External Place State (Routing & Dispatch Selection)
  var selectedRescueTarget = null;
  var latestVerifiedProviders = [];
  var registeredOsmPartners = []; // Cache of public.service_providers with non-null osm_id
  var latestExternalPlaces = [];
  var isSubmittingRescueRequest = false;

  // In-memory cache for OpenStreetMap Overpass queries
  // 5-minute TTL for successful queries with places; 30-second TTL for genuine empty results
  var overpassCache = {};
  var OVERPASS_CACHE_TTL_MS = 5 * 60 * 1000;
  var OVERPASS_EMPTY_CACHE_TTL_MS = 30 * 1000;
  var lastKnownGoodPlaces = {}; // serviceType -> { timestamp, places, lat, lon, radiusKm }
  var activeOverpassAbortController = null;
  var isExternalPlacesLoading = false;

  // Multi-endpoint Overpass API fallback pool
  function getOverpassEndpoints() {
    var isFileProto = (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:');
    var isLocalHost = (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));
    var port = (typeof window !== 'undefined' && window.location && window.location.port) ? String(window.location.port) : '';

    var list = [];

    // 1. Current origin's local proxy (works for any port or hostname)
    var origin = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') ? window.location.origin : (port === '8080' ? 'http://localhost:8080' : '');
    if (origin && !isFileProto) {
      list.push(origin + '/api/overpass');
    }
    list.push('/api/overpass');

    // 2. High-availability global Overpass API mirrors
    list.push('https://overpass-api.de/api/interpreter');
    list.push('https://lz4.overpass-api.de/api/interpreter');
    list.push('https://z.overpass-api.de/api/interpreter');
    list.push('https://overpass.kumi.systems/api/interpreter');

    // 3. Fallback to local proxy if running on a different port (e.g. port 5500 Live Server)
    if (isLocalHost && port !== '8080' && !isFileProto) {
      list.push('http://localhost:8080/api/overpass');
      list.push('http://127.0.0.1:8080/api/overpass');
    }

    return list;
  }
  var OVERPASS_ENDPOINTS = getOverpassEndpoints();

  /**
   * Check if a registered provider's supported services match the requested service category,
   * normalizing standard service aliases (e.g. tyre <-> tyres, mechanics <-> mechanic)
   * without weakening service integrity or displaying ineligible providers.
   * @param {string[]} serviceTypes
   * @param {string} selectedService
   * @returns {boolean}
   */
  function isProviderEligibleForService(serviceTypes, selectedService) {
    if (!Array.isArray(serviceTypes) || !selectedService) return false;
    var sel = String(selectedService).toLowerCase().trim();
    var normTypes = serviceTypes.map(function (s) { return String(s).toLowerCase().trim(); });

    if (normTypes.indexOf(sel) !== -1) return true;

    if (sel === 'tyre' || sel === 'tyres') {
      return normTypes.indexOf('tyre') !== -1 || normTypes.indexOf('tyres') !== -1;
    }
    if (sel === 'mechanics' || sel === 'mechanic') {
      return normTypes.indexOf('mechanics') !== -1 || normTypes.indexOf('mechanic') !== -1;
    }
    if (sel === 'battery' || sel === 'batteries') {
      return normTypes.indexOf('battery') !== -1 || normTypes.indexOf('batteries') !== -1;
    }
    if (sel === 'towing' || sel === 'tow') {
      return normTypes.indexOf('towing') !== -1 || normTypes.indexOf('tow') !== -1;
    }
    if (sel === 'general') {
      return normTypes.indexOf('general') !== -1 || normTypes.length > 0;
    }
    return false;
  }

  /**
   * Validate that latitude and longitude are finite numbers within standard WGS84 ranges:
   * Latitude: -90.0 to +90.0
   * Longitude: -180.0 to +180.0
   * @param {*} lat
   * @param {*} lon
   * @returns {boolean}
   */
  function isValidCoordinate(lat, lon) {
    return (
      typeof lat === 'number' && !isNaN(lat) && isFinite(lat) && lat >= -90 && lat <= 90 &&
      typeof lon === 'number' && !isNaN(lon) && isFinite(lon) && lon >= -180 && lon <= 180
    );
  }

  /**
   * Calculate geodesic distance between two coordinate pairs using the Haversine formula
   * @param {number} lat1
   * @param {number} lon1
   * @param {number} lat2
   * @param {number} lon2
   * @returns {number|null} Distance in kilometers, or null if any coordinate is invalid or out-of-range
   */
  function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
    if (!isValidCoordinate(lat1, lon1) || !isValidCoordinate(lat2, lon2)) {
      return null;
    }
    var R = 6371; // Earth radius in km
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function formatDistance(km) {
    if (typeof km !== 'number' || isNaN(km)) return '';
    if (km < 1) {
      return Math.round(km * 1000) + ' m away';
    }
    return km.toFixed(1) + ' km away';
  }

  /**
   * Build spatial cache key with ~1km coordinate rounding
   */
  function getOverpassCacheKey(serviceType, lat, lon, radiusKm) {
    var latGrid = Number(lat).toFixed(2);
    var lonGrid = Number(lon).toFixed(2);
    return latGrid + ',' + lonGrid + ':' + serviceType + ':' + radiusKm;
  }

  /**
   * Build targeted Overpass QL query for the specified service category
   */
  function buildOverpassQuery(serviceType, lat, lon, radiusMeters) {
    var r = Math.round(radiusMeters);
    var latF = Number(lat).toFixed(6);
    var lonF = Number(lon).toFixed(6);

    var parts = [];
    if (serviceType === 'towing') {
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["emergency"="towing"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["amenity"="vehicle_recovery"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["craft"="car_recovery"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["service:vehicle:towing"="yes"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["breakdown"="yes"];');
    } else if (serviceType === 'tyre') {
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["shop"~"^(tyres|tires)$"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["craft"~"^(tyre_repair|vulcanizer)$"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["service:vehicle:tyres"="yes"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["service:vehicle:tires"="yes"];');
    } else if (serviceType === 'battery') {
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["shop"~"^(batteries|battery)$"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["craft"="battery_repair"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["amenity"="charging_station"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["service:vehicle:battery"="yes"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["service:vehicle:electrical"="yes"];');
    } else if (serviceType === 'fuel') {
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["amenity"="fuel"];');
    } else if (serviceType === 'mechanics') {
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["shop"="car_repair"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["craft"~"^(car_repair|mechanic)$"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["shop"="motorcycle_repair"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["service:vehicle:repair"="yes"];');
    } else {
      // General breakdown / roadside assistance
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["amenity"="fuel"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["shop"="car_repair"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["shop"~"^(tyres|tires)$"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["craft"~"^(car_repair|mechanic|vulcanizer)$"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["amenity"="vehicle_recovery"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["emergency"="towing"];');
      parts.push('nwr(around:' + r + ',' + latF + ',' + lonF + ')["amenity"="charging_station"];');
    }

    return '[out:json][timeout:25];(' + parts.join('') + ');out body center 30;';
  }

  /**
   * Determine human-readable category badge based on OSM element tags
   */
  function getExternalCategoryLabel(tags, defaultCategory) {
    if (!tags) tags = {};
    if (tags.emergency === 'towing' || tags.amenity === 'vehicle_recovery' || tags['service:vehicle:towing'] === 'yes' || tags.craft === 'car_recovery' || tags.breakdown === 'yes' || (tags.shop === 'car_repair' && tags.towing === 'yes')) {
      return 'Towing & Recovery';
    }
    if (tags.shop === 'tyres' || tags.shop === 'tires' || tags['service:vehicle:tyres'] === 'yes' || tags['service:vehicle:tires'] === 'yes' || tags.craft === 'tyre_repair' || tags.craft === 'vulcanizer' || (tags.shop === 'car_repair' && (tags.tyres === 'yes' || tags.tires === 'yes'))) {
      return 'Tyre Service & Repair';
    }
    if (tags.shop === 'batteries' || tags.shop === 'battery' || tags.craft === 'battery_repair' || tags['service:vehicle:battery'] === 'yes' || tags['service:vehicle:electrical'] === 'yes') {
      return 'Battery & Electrical';
    }
    if (tags.amenity === 'charging_station') {
      return 'EV Charging Station';
    }
    if (tags.amenity === 'fuel') {
      return 'Fuel Station';
    }
    if (tags.shop === 'motorcycle_repair') {
      return 'Motorcycle & Auto Repair';
    }
    if (tags.shop === 'car_repair' || tags.craft === 'car_repair' || tags.craft === 'mechanic' || tags['service:vehicle:repair'] === 'yes') {
      return 'Auto Repair & Mechanic';
    }
    var catLabels = {
      towing: 'Towing & Recovery',
      tyre: 'Tyre Service & Repair',
      battery: 'Battery Service',
      fuel: 'Fuel Station',
      mechanics: 'Auto Mechanic & Garage',
      general: 'Roadside Auto Service'
    };
    return catLabels[defaultCategory] || 'Local Automotive Business';
  }

  /**
   * Format address or geographic coordinates from OSM tags
   */
  function formatExternalLocation(tags, lat, lon) {
    if (!tags) tags = {};
    var parts = [];
    var houseNumber = tags['addr:housenumber'];
    var street = tags['addr:street'];
    var locality = tags['addr:suburb'] || tags['addr:district'] || tags['addr:neighbourhood'];
    var city = tags['addr:city'] || tags['addr:town'] || tags['addr:village'];

    if (houseNumber && street) {
      parts.push(houseNumber + ' ' + street);
    } else if (street) {
      parts.push(street);
    }

    if (locality) parts.push(locality);
    if (city) parts.push(city);

    if (parts.length > 0) {
      return parts.join(', ');
    }

    if (tags['addr:full']) {
      return tags['addr:full'];
    }

    return 'Coordinates: ' + Number(lat).toFixed(4) + ', ' + Number(lon).toFixed(4);
  }

  /**
   * Safely query real-world places from OpenStreetMap Overpass API with multi-endpoint fallback and caching
   */
  async function fetchNearbyOverpassPlaces(lat, lon, serviceType, radiusKm) {
    if (!isValidCoordinate(lat, lon)) {
      return { success: false, condition: 'D', error: 'Invalid breakdown coordinates' };
    }
    if (typeof radiusKm !== 'number' || isNaN(radiusKm) || radiusKm <= 0) {
      radiusKm = 15;
    }

    var bypassCache = (typeof window !== 'undefined' && (window.__ROAD_RESCUE_BYPASS_CACHE === true || (window.location && window.location.search && window.location.search.indexOf('nocache=1') !== -1)));
    var cacheKey = getOverpassCacheKey(serviceType, lat, lon, radiusKm);
    var cached = overpassCache[cacheKey];
    if (cached && !bypassCache) {
      var ttl = cached.empty ? OVERPASS_EMPTY_CACHE_TTL_MS : OVERPASS_CACHE_TTL_MS;
      if (Date.now() - cached.timestamp < ttl) {
        console.debug('⚡ [Road Rescue Overpass] Cache hit (' + (cached.empty ? 'empty/short' : 'valid/5min') + '):', cacheKey);
        return {
          success: true,
          condition: cached.condition || (cached.places && cached.places.length ? 'A' : 'B'),
          places: cached.places,
          fromCache: true,
          totalRawElements: cached.totalRawElements || 0
        };
      }
    }

    var radiusMeters = Math.round(radiusKm * 1000);
    var query = buildOverpassQuery(serviceType, lat, lon, radiusMeters);

    var endpoints = getOverpassEndpoints();
    var lastError = null;
    var lastStatus = null;

    // Abort previous in-flight request if a new search is initiated
    if (activeOverpassAbortController) {
      try {
        activeOverpassAbortController.abort();
      } catch (_) {}
      activeOverpassAbortController = null;
    }
    var currentRequestController = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    activeOverpassAbortController = currentRequestController;
    isExternalPlacesLoading = true;

    for (var i = 0; i < endpoints.length; i++) {
      if (currentRequestController && currentRequestController.signal && currentRequestController.signal.aborted) {
        break;
      }
      var endpoint = endpoints[i];
      var isProxy = endpoint.indexOf('/api/overpass') !== -1;
      // Bounded timeout: proxy has 22s deadline, so give it 25s; direct mirrors get 6s each
      var timeoutMs = isProxy ? 25000 : 6000;

      var attemptController = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timeoutId = attemptController ? setTimeout(function () {
        attemptController.abort();
      }, timeoutMs) : null;

      var onParentAbort = function () {
        if (attemptController) {
          attemptController.abort();
        }
      };
      if (currentRequestController && currentRequestController.signal) {
        currentRequestController.signal.addEventListener('abort', onParentAbort, { once: true });
      }

      try {
        var fetchUrl = endpoint;
        var fetchOpts = {
          signal: attemptController ? attemptController.signal : undefined
        };

        if (endpoint.indexOf('/api/overpass') !== -1) {
          fetchOpts.method = 'POST';
          fetchOpts.headers = {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
          };
          if (bypassCache) {
            fetchOpts.headers['X-Bypass-Cache'] = 'true';
            fetchUrl = endpoint + (endpoint.indexOf('?') === -1 ? '?nocache=1' : '&nocache=1');
          }
          fetchOpts.body = 'data=' + encodeURIComponent(query) + '&service=' + encodeURIComponent(serviceType) + '&lat=' + lat + '&lon=' + lon + '&radius=' + radiusKm;
        } else {
          fetchOpts.method = 'GET';
          fetchOpts.headers = {
            'Accept': 'application/json'
          };
          fetchUrl = endpoint + '?data=' + encodeURIComponent(query);
        }

        var tStart = Date.now();
        var res = await fetch(fetchUrl, fetchOpts);
        var elapsed = Date.now() - tStart;
        lastStatus = res.status;

        if (res.ok) {
          var json;
          try {
            json = await res.json();
          } catch (jsonErr) {
            console.warn('⚠️ [Road Rescue Overpass] Malformed non-JSON response from ' + endpoint + ' (Condition E):', jsonErr);
            lastError = new Error('Malformed JSON response from directory (Condition E)');
            continue;
          }

          if (!json || !Array.isArray(json.elements)) {
            console.warn('⚠️ [Road Rescue Overpass] Missing elements array in response from ' + endpoint + ' (Condition E)');
            lastError = new Error('Invalid directory response structure (Condition E)');
            continue;
          }

          var rawElements = json.elements;
          var places = [];
          var seen = {};
          var validCoordsCount = 0;

          for (var j = 0; j < rawElements.length; j++) {
            var el = rawElements[j];
            if (!el) continue;

            var pLat = null;
            var pLon = null;

            if (typeof el.lat === 'number' && !isNaN(el.lat)) {
              pLat = el.lat;
            } else if (el.center && typeof el.center.lat === 'number' && !isNaN(el.center.lat)) {
              pLat = el.center.lat;
            } else if (el.bounds && typeof el.bounds.minlat === 'number' && typeof el.bounds.maxlat === 'number') {
              pLat = (el.bounds.minlat + el.bounds.maxlat) / 2;
            }

            if (typeof el.lon === 'number' && !isNaN(el.lon)) {
              pLon = el.lon;
            } else if (el.center && typeof el.center.lon === 'number' && !isNaN(el.center.lon)) {
              pLon = el.center.lon;
            } else if (el.bounds && typeof el.bounds.minlon === 'number' && typeof el.bounds.maxlon === 'number') {
              pLon = (el.bounds.minlon + el.bounds.maxlon) / 2;
            }

            if (!isValidCoordinate(pLat, pLon)) continue;
            validCoordsCount++;

            var dist = calculateHaversineDistance(lat, lon, pLat, pLon);
            if (dist === null || dist > radiusKm) continue;

            var tags = el.tags || {};
            var catLabel = getExternalCategoryLabel(tags, serviceType);
            var rawName = (tags.name || tags.brand || tags.operator || '').trim();
            var name = rawName || catLabel;

            // Deduplicate places by name and proximity
            var dedupKey = name.toLowerCase() + ':' + pLat.toFixed(3) + ',' + pLon.toFixed(3);
            if (seen[dedupKey]) continue;
            seen[dedupKey] = true;

            var address = formatExternalLocation(tags, pLat, pLon);
            var phone = (tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '').trim();
            var openingHours = (tags.opening_hours || '').trim();

            var osmType = (el.type || 'node').toLowerCase();
            var canonicalOsmId = osmType + '/' + el.id;

            places.push({
              id: 'osm-' + el.id,
              osmId: canonicalOsmId,
              osmType: osmType,
              rawOsmId: el.id,
              name: name,
              category: catLabel,
              distanceKm: dist,
              latitude: pLat,
              longitude: pLon,
              address: address,
              phone: phone,
              openingHours: openingHours,
              tags: tags
            });
          }

          // Sort nearest to farthest
          places.sort(function (a, b) {
            return a.distanceKm - b.distanceKm;
          });

          // Limit to top 15 results
          if (places.length > 15) {
            places = places.slice(0, 15);
          }

          // Determine condition
          var condition = 'A';
          if (places.length > 0) {
            condition = 'A';
            // Save as last known good places for this category
            lastKnownGoodPlaces[serviceType] = {
              timestamp: Date.now(),
              places: places.slice(),
              lat: lat,
              lon: lon,
              radiusKm: radiusKm
            };
            console.log('✅ [Road Rescue Overpass] Condition A: Found ' + places.length + ' businesses (' + rawElements.length + ' raw) from ' + endpoint + ' in ' + elapsed + 'ms');
          } else if (rawElements.length === 0) {
            condition = 'B';
            console.log('ℹ️ [Road Rescue Overpass] Condition B: Zero elements returned by OSM within ' + radiusKm + ' km (' + endpoint + ') in ' + elapsed + 'ms');
          } else {
            condition = 'C';
            console.log('ℹ️ [Road Rescue Overpass] Condition C: ' + rawElements.length + ' raw elements returned (' + validCoordsCount + ' with valid coords), but 0 fell within ' + radiusKm + ' km (' + endpoint + ') in ' + elapsed + 'ms');
          }

          // Structured diagnostic event
          console.debug('📡 [Road Rescue OSM Discovery]', {
            endpoint: endpoint,
            service: serviceType,
            radiusKm: radiusKm,
            condition: condition,
            rawCount: rawElements.length,
            validCoords: validCoordsCount,
            finalCount: places.length,
            durationMs: elapsed
          });

          // Intelligent Caching:
          // Valid results cached for 5 minutes; empty results cached for 30s only; failures never cached.
          overpassCache[cacheKey] = {
            timestamp: Date.now(),
            empty: places.length === 0,
            condition: condition,
            totalRawElements: rawElements.length,
            places: places
          };

          isExternalPlacesLoading = false;
          return {
            success: true,
            condition: condition,
            places: places,
            totalRawElements: rawElements.length
          };
        } else {
          lastError = new Error('HTTP ' + res.status + ' from ' + endpoint);
          console.warn('⚠️ [Road Rescue Overpass] Endpoint ' + endpoint + ' returned HTTP ' + res.status + ' (' + elapsed + 'ms)');
        }
      } catch (err) {
        lastError = err;
        console.warn('⚠️ [Road Rescue Overpass] Endpoint ' + endpoint + ' fetch error:', err.message || err);
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        if (currentRequestController && currentRequestController.signal && onParentAbort) {
          currentRequestController.signal.removeEventListener('abort', onParentAbort);
        }
      }
    }

    isExternalPlacesLoading = false;

    if (currentRequestController && currentRequestController.signal && currentRequestController.signal.aborted) {
      return {
        success: false,
        condition: 'D',
        aborted: true,
        error: 'Search cancelled by newer request'
      };
    }

    // Check if we have last-known-good places for this service category to maintain continuous business visibility
    var lkg = lastKnownGoodPlaces[serviceType];
    if (lkg && !bypassCache && Array.isArray(lkg.places) && lkg.places.length > 0) {
      var lkgDist = calculateHaversineDistance(lat, lon, lkg.lat, lkg.lon);
      if (lkgDist !== null && lkgDist <= 25 && (Date.now() - lkg.timestamp < 30 * 60 * 1000)) {
        var staleMinutes = Math.max(1, Math.round((Date.now() - lkg.timestamp) / 60000));
        console.info('ℹ️ [Road Rescue Overpass] Serving ' + lkg.places.length + ' last-known-good places (' + staleMinutes + 'm old) while upstream reconnects');
        return {
          success: true,
          isStaleFallback: true,
          staleAgeMinutes: staleMinutes,
          condition: 'A',
          places: lkg.places.slice(),
          totalRawElements: lkg.places.length
        };
      }
    }

    var conditionOut = (lastError && lastError.message && lastError.message.indexOf('Condition E') !== -1) ? 'E' : 'D';
    console.warn('⚠️ [Road Rescue Overpass] All endpoints failed. Condition: ' + conditionOut + '. Error:', (lastError && lastError.message) || 'Directory search unavailable');

    // Never cache failures!
    return {
      success: false,
      condition: conditionOut,
      lastStatusCode: lastStatus,
      error: (lastError && lastError.message) || 'Directory search unavailable'
    };
  }

  // ── Selected Target (Verified Provider or External Place) State & Actions ──

  function setSelectedRescueTarget(target) {
    if (!target) {
      clearSelectedRescueTarget();
      return;
    }
    selectedRescueTarget = target;
    renderSelectedRoutingPanel();
    updateSelectableCardUI();
    updateSubmitButtonLabel();

    // Pan map to selected provider/business location if coordinates are valid
    if (locationMap && typeof target.latitude === 'number' && typeof target.longitude === 'number') {
      try {
        locationMap.setView([target.latitude, target.longitude], Math.max(locationMap.getZoom(), 14), {
          animate: true,
          duration: 0.6
        });
      } catch (e) { }
    }
  }

  function clearSelectedRescueTarget() {
    selectedRescueTarget = null;
    renderSelectedRoutingPanel();
    updateSelectableCardUI();
    updateSubmitButtonLabel();
  }

  function updateSubmitButtonLabel() {
    var submitText = document.getElementById('btn-submit-request-text');
    if (!submitText) return;

    if (!selectedRescueTarget) {
      submitText.textContent = 'Submit Rescue Request';
    } else if (selectedRescueTarget.type === 'verified') {
      var name = selectedRescueTarget.name || 'Provider';
      if (name.length > 25) name = name.substring(0, 22) + '...';
      submitText.textContent = 'Request Rescue from ' + name;
    } else if (selectedRescueTarget.type === 'external') {
      submitText.textContent = 'Log Request for External Contact';
    }
  }

  function updateSelectableCardUI() {
    // 1. Update verified cards
    var verifiedCards = document.querySelectorAll('.selectable-provider-card');
    verifiedCards.forEach(function (card) {
      var provId = card.getAttribute('data-provider-id');
      var isSelected = (selectedRescueTarget && selectedRescueTarget.type === 'verified' && selectedRescueTarget.id === provId);
      var nameEl = card.querySelector('.provider-item-name');
      var originalName = card.getAttribute('data-provider-name');
      if (!originalName) {
        var p = latestVerifiedProviders.find(function (item) { return item.id === provId; });
        if (p) {
          originalName = p.name;
          card.setAttribute('data-provider-name', originalName);
        }
      }

      if (isSelected) {
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
        if (nameEl && originalName) {
          if (selectedRescueTarget.isOsmPartner && selectedRescueTarget.osmShopName) {
            nameEl.innerHTML = escapeHtml(selectedRescueTarget.osmShopName) +
              '<span class="provider-linked-osm-tag" style="display:block;font-size:11px;font-weight:normal;color:var(--color-primary-light,#38bdf8);margin-top:2px;">(via ' + escapeHtml(originalName) + ')</span>';
          } else {
            nameEl.textContent = originalName;
          }
        }
      } else {
        card.classList.remove('selected');
        card.setAttribute('aria-checked', 'false');
        if (nameEl && originalName) {
          nameEl.textContent = originalName;
        }
      }
      var radio = card.querySelector('input[type="radio"]');
      if (radio) radio.checked = !!isSelected;
    });

    // 2. Update external cards (handles both unlinked directory places and linked partners)
    var externalCards = document.querySelectorAll('.selectable-external-card');
    externalCards.forEach(function (card) {
      var isPartnerLinked = card.getAttribute('data-partner-linked') === 'true';
      var isSelected = false;
      if (isPartnerLinked) {
        var provId = card.getAttribute('data-provider-id');
        isSelected = (selectedRescueTarget && selectedRescueTarget.type === 'verified' && selectedRescueTarget.id === provId);
      } else {
        var placeId = card.getAttribute('data-external-id');
        isSelected = (selectedRescueTarget && selectedRescueTarget.type === 'external' && selectedRescueTarget.id === placeId);
      }
      if (isSelected) {
        card.classList.add('selected');
        card.setAttribute('aria-checked', 'true');
      } else {
        card.classList.remove('selected');
        card.setAttribute('aria-checked', 'false');
      }
      var radio = card.querySelector('input[type="radio"]');
      if (radio) radio.checked = !!isSelected;
    });
  }

  function renderSelectedRoutingPanel() {
    var panel = document.getElementById('selected-routing-panel');
    if (!panel) return;

    if (!selectedRescueTarget) {
      panel.innerHTML = '';
      panel.classList.add('hidden');
      return;
    }

    panel.classList.remove('hidden');

    if (selectedRescueTarget.type === 'verified') {
      var distanceBadge = (selectedRescueTarget.distanceKm !== undefined && selectedRescueTarget.distanceKm !== null)
        ? '<span class="target-meta-pill">📍 ' + formatDistance(selectedRescueTarget.distanceKm) + ' away</span>'
        : '';
      var ratingBadge = selectedRescueTarget.rating
        ? '<span class="target-meta-pill rating">★ ' + Number(selectedRescueTarget.rating).toFixed(1) + ' rating</span>'
        : '';
      var phoneBadge = selectedRescueTarget.phone
        ? '<span class="target-meta-pill phone">📞 ' + escapeHtml(selectedRescueTarget.phone) + '</span>'
        : '';
      var addressBadge = selectedRescueTarget.address
        ? '<span class="target-meta-pill address">' + escapeHtml(selectedRescueTarget.address) + '</span>'
        : '';

      var partnerBadge = selectedRescueTarget.isOsmPartner && selectedRescueTarget.osmId
        ? '<span class="routing-badge partner-tag">OSM Linked Partner (' + escapeHtml(selectedRescueTarget.osmId) + ')</span>'
        : '<span class="routing-badge verified-tag">In-App Dispatch Guaranteed</span>';
      var routingTitle = selectedRescueTarget.isOsmPartner
        ? 'Directing Request to Linked Road Rescue Partner'
        : 'Directing Request to Verified Provider';
      var stationSubtext = (selectedRescueTarget.isOsmPartner && selectedRescueTarget.providerName && selectedRescueTarget.providerName !== selectedRescueTarget.name)
        ? '<span style="display:block;font-size:12px;font-weight:normal;color:var(--color-text-secondary);margin-top:2px;">Station: ' + escapeHtml(selectedRescueTarget.providerName) + '</span>'
        : '';
      var noteText = selectedRescueTarget.isOsmPartner
        ? 'Your rescue request will be directly dispatched in-app to <strong>' + escapeHtml(selectedRescueTarget.name) + '</strong> (linked via OpenStreetMap identity <code>' + escapeHtml(selectedRescueTarget.osmId) + '</code>). They will receive your GPS breakdown coordinates and vehicle breakdown details upon submission.'
        : 'Your rescue request will be directly linked to <strong>' + escapeHtml(selectedRescueTarget.name) + '</strong>. They will receive your GPS breakdown coordinates and vehicle breakdown details upon submission.';

      panel.innerHTML =
        '<div class="selected-routing-card verified animate-fade-in">' +
        '<div class="selected-routing-header">' +
        '<div class="selected-routing-title-group">' +
        '<span class="routing-badge verified">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>' +
        escapeHtml(routingTitle) +
        '</span>' +
        partnerBadge +
        '</div>' +
        '<button type="button" class="btn-clear-selection" id="btn-clear-target-selection" title="Clear selection and submit a general dispatch request">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
        'Clear Selection' +
        '</button>' +
        '</div>' +
        '<div class="selected-routing-body">' +
        '<div class="selected-target-main">' +
        '<h4 class="selected-target-name">' + escapeHtml(selectedRescueTarget.name) + stationSubtext + '</h4>' +
        '<div class="selected-target-meta">' +
        distanceBadge +
        ratingBadge +
        phoneBadge +
        addressBadge +
        '</div>' +
        '</div>' +
        '<p class="selected-target-note">' +
        noteText +
        '</p>' +
        '</div>' +
        '</div>';
    } else if (selectedRescueTarget.type === 'external') {
      var extDistance = (selectedRescueTarget.distanceKm !== undefined && selectedRescueTarget.distanceKm !== null)
        ? '<span class="target-meta-pill">📍 ' + formatDistance(selectedRescueTarget.distanceKm) + ' away</span>'
        : '';
      var extCat = selectedRescueTarget.category
        ? '<span class="target-meta-pill category">' + escapeHtml(selectedRescueTarget.category) + '</span>'
        : '';
      var extAddr = selectedRescueTarget.address
        ? '<span class="target-meta-pill address">' + escapeHtml(selectedRescueTarget.address) + '</span>'
        : '';

      var phoneAction = selectedRescueTarget.phone
        ? '<a href="tel:' + escapeHtml(selectedRescueTarget.phone) + '" class="btn btn-outline btn-sm external-action-btn phone" id="btn-routing-call-target">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>' +
        'Call Business: ' + escapeHtml(selectedRescueTarget.phone) +
        '</a>'
        : '';

      var gmapsUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(selectedRescueTarget.latitude) + ',' + encodeURIComponent(selectedRescueTarget.longitude);
      var directionsAction =
        '<a href="' + gmapsUrl + '" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm external-action-btn directions" id="btn-routing-directions-target">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>' +
        'Get Directions (Google Maps)' +
        '</a>';

      var claimOsmParam = selectedRescueTarget.osmId ? ('claim_osm=' + encodeURIComponent(selectedRescueTarget.osmId) + '&') : '';
      var enrollUrl = '#/provider-apply?' + claimOsmParam + 'claim_name=' + encodeURIComponent(selectedRescueTarget.name || '');
      var enrollAction =
        '<a href="' + enrollUrl + '" class="btn btn-outline btn-sm external-action-btn enroll" id="btn-routing-enroll-target">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>' +
        'Own this shop? Partner with us' +
        '</a>';

      panel.innerHTML =
        '<div class="selected-routing-card external animate-fade-in">' +
        '<div class="selected-routing-header">' +
        '<div class="selected-routing-title-group">' +
        '<span class="routing-badge external">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
        'External Request Summary — NOT Sent to Business' +
        '</span>' +
        '<span class="routing-badge external-tag">Directory Planning Only</span>' +
        '</div>' +
        '<button type="button" class="btn-clear-selection" id="btn-clear-target-selection" title="Clear selection">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
        'Clear Selection' +
        '</button>' +
        '</div>' +
        '<div class="selected-routing-body">' +
        '<div class="selected-target-main">' +
        '<h4 class="selected-target-name">' + escapeHtml(selectedRescueTarget.name) + '</h4>' +
        '<div class="selected-target-meta">' +
        extCat +
        extDistance +
        extAddr +
        '</div>' +
        '</div>' +
        '<div class="external-routing-alert" role="alert">' +
        '<strong>⚠️ Notice: External business not enrolled in Road Rescue dispatch</strong>' +
        '<span>This business was discovered via OpenStreetMap and cannot receive in-app rescue dispatches. Submitting this form will record this breakdown in your driver log for your records, but <strong>will NOT dispatch or notify this business</strong>. Contact them directly using the options below or drive to their shop.</span>' +
        '</div>' +
        '<div class="external-action-buttons">' +
        phoneAction +
        directionsAction +
        enrollAction +
        '</div>' +
        '</div>' +
        '</div>';
    }

    var clearBtn = document.getElementById('btn-clear-target-selection');
    if (clearBtn) {
      clearBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        clearSelectedRescueTarget();
      });
    }
  }

  /**
   * Render verified registered Road Rescue providers from Supabase
   */
  async function renderRegisteredProviders(userLat, userLon, selectedService, querySeq) {
    var contentEl = document.getElementById('verified-providers-list-content');
    if (!contentEl) return;

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      if (querySeq !== activeProvidersQuerySeq) return;
      contentEl.innerHTML =
        '<div class="nearby-providers-empty">' +
        '<p>Unable to connect to verified provider network. You can still submit your rescue request directly below.</p>' +
        '</div>';
      return;
    }

    try {
      var res = await supabase
        .from('service_providers')
        .select('id, name, service_types, latitude, longitude, address, is_available, rating, osm_id')
        .eq('is_available', true)
        .not('latitude', 'is', null)
        .not('longitude', 'is', null);

      if (res.error && res.error.message && res.error.message.indexOf('osm_id') !== -1) {
        // Fallback for pre-migration state
        res = await supabase
          .from('service_providers')
          .select('id, name, service_types, latitude, longitude, address, is_available, rating')
          .eq('is_available', true)
          .not('latitude', 'is', null)
          .not('longitude', 'is', null);
      }

      if (querySeq !== activeProvidersQuerySeq) return;

      if (res.error) {
        console.warn('⚠️ [Road Rescue Providers] Discovery query notice:', res.error.message || 'Access restricted');
        var isAuthError = res.error.code === '42501' || (res.error.message && res.error.message.indexOf('permission denied') !== -1);
        if (isAuthError) {
          contentEl.innerHTML =
            '<div class="nearby-providers-empty">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color: var(--color-neutral-400);"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>' +
            '<p style="margin: 0; font-weight: 500; color: var(--color-text-secondary);">Sign in to your driver account to view verified provider dispatch status and request direct assistance.</p>' +
            '<div style="margin-top: 8px;"><a href="#/login" class="btn btn-primary btn-sm">Sign In to Request</a></div>' +
            '</div>';
        } else {
          contentEl.innerHTML =
            '<div class="nearby-providers-empty">' +
            '<p>Unable to load registered providers at this time. You can still submit your request below for dispatch.</p>' +
            '</div>';
        }
        return;
      }

      var data = res.data || [];
      if (Array.isArray(data)) {
        data.forEach(function (p) {
          if (p.osm_id && !registeredOsmPartners.some(function (op) { return op.id === p.id; })) {
            registeredOsmPartners.push(p);
          }
        });
      }

      // Filter: valid coordinates, availability, and matching service type (with alias normalization)
      var matched = data.filter(function (prov) {
        if (!isValidCoordinate(prov.latitude, prov.longitude)) return false;
        if (prov.is_available !== true) return false;
        if (!isProviderEligibleForService(prov.service_types, selectedService)) {
          return false;
        }
        return true;
      });

      // Geodesic distance within selected radius
      var withinRadius = [];
      for (var i = 0; i < matched.length; i++) {
        var p = matched[i];
        var dist = calculateHaversineDistance(userLat, userLon, p.latitude, p.longitude);
        if (dist !== null && dist <= nearbyRadiusKm) {
          p.distanceKm = dist;
          withinRadius.push(p);
        }
      }

      withinRadius.sort(function (a, b) {
        return a.distanceKm - b.distanceKm;
      });

      // Update provider markers on Leaflet map
      if (locationMap && typeof L !== 'undefined') {
        if (!providerMarkersGroup) {
          providerMarkersGroup = L.layerGroup().addTo(locationMap);
        } else {
          providerMarkersGroup.clearLayers();
        }

        withinRadius.forEach(function (prov) {
          var marker = L.circleMarker([prov.latitude, prov.longitude], {
            radius: 7,
            fillColor: '#38bdf8',
            color: '#0284c7',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.85
          });

          var popupContent =
            '<div style="font-family: var(--font-body, sans-serif); min-width: 140px; padding: 2px;">' +
            '<div style="font-size: 10px; font-weight: 700; color: #0284c7; text-transform: uppercase; margin-bottom: 2px;">★ Verified Provider</div>' +
            '<div style="font-weight: 600; font-size: 13px; color: #0f172a; margin-bottom: 2px;">' + escapeHtml(prov.name) + '</div>' +
            '<div style="font-size: 11px; color: #64748b; margin-bottom: 4px;">' + formatDistance(prov.distanceKm) + '</div>' +
            '<div style="font-size: 11px; color: #d97706; font-weight: 600;">★ ' + (prov.rating ? Number(prov.rating).toFixed(1) : '5.0') + '</div>' +
            '</div>';

          marker.bindPopup(popupContent);
          providerMarkersGroup.addLayer(marker);
        });
      }

      if (withinRadius.length === 0) {
        if (data.length === 0) {
          contentEl.innerHTML =
            '<div class="nearby-providers-empty">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color: var(--color-neutral-400); margin-bottom: 2px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
            '<p style="margin: 0; font-weight: 500; color: var(--color-text-secondary);">No nearby providers are registered yet. Please try again later.</p>' +
            '<span style="font-size: 11px; color: var(--color-neutral-400);">You can still submit your rescue request below — our dispatch operations will process your ticket.</span>' +
            '</div>';
        } else {
          var srvLabel = SERVICE_NAMES[selectedService] || selectedService;
          contentEl.innerHTML =
            '<div class="nearby-providers-empty">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color: var(--color-neutral-400);"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>' +
            '<p style="margin: 0; font-weight: 500; color: var(--color-text-secondary);">No verified providers found within ' + nearbyRadiusKm + ' km for ' + escapeHtml(srvLabel) + '.</p>' +
            '<span style="font-size: 11px; color: var(--color-neutral-400);">Submit your request below for dispatch routing, or check real-world nearby businesses below.</span>' +
            '</div>';
        }
      } else {
        latestVerifiedProviders = withinRadius;
        var html = '';
        withinRadius.forEach(function (prov) {
          var isSelected = (selectedRescueTarget && selectedRescueTarget.type === 'verified' && selectedRescueTarget.id === prov.id);
          var serviceBadges = (Array.isArray(prov.service_types) ? prov.service_types : [])
            .map(function (s) {
              return '<span class="provider-tag">' + escapeHtml(s) + '</span>';
            })
            .join('');

          // If selected via an OSM partner shop, show the selected OSM shop name
          var displayName = prov.name;
          var subBadge = '';
          if (isSelected && selectedRescueTarget && selectedRescueTarget.isOsmPartner && selectedRescueTarget.osmShopName) {
            displayName = selectedRescueTarget.osmShopName;
            subBadge = '<span class="provider-linked-osm-tag" style="display:block;font-size:11px;font-weight:normal;color:var(--color-primary-light,#38bdf8);margin-top:2px;">(via ' + escapeHtml(prov.name) + ')</span>';
          }

          html +=
            '<div class="provider-item-card selectable-provider-card' + (isSelected ? ' selected' : '') + '" data-provider-id="' + escapeHtml(prov.id) + '" data-provider-name="' + escapeHtml(prov.name) + '" role="radio" aria-checked="' + (isSelected ? 'true' : 'false') + '" tabindex="0">' +
            '<input type="radio" class="provider-hidden-radio" name="rescue_provider_choice" value="' + escapeHtml(prov.id) + '"' + (isSelected ? ' checked' : '') + ' tabindex="-1" aria-hidden="true">' +
            '<div class="provider-card-main">' +
            '<div class="provider-radio-indicator" aria-hidden="true">' +
            '<span class="provider-radio-inner-dot"></span>' +
            '</div>' +
            '<div class="provider-item-info" style="flex: 1;">' +
            '<h5 class="provider-item-name">' + escapeHtml(displayName) + subBadge + '</h5>' +
            '<div class="provider-item-tags">' + serviceBadges + '</div>' +
            '</div>' +
            '<div class="provider-item-meta">' +
            '<span class="provider-rating-badge">★ ' + (prov.rating ? Number(prov.rating).toFixed(1) : '5.0') + '</span>' +
            '<span class="provider-distance-badge">' + formatDistance(prov.distanceKm) + '</span>' +
            '</div>' +
            '</div>' +
            '</div>';
        });
        contentEl.innerHTML = html;

        // Attach click listeners to verified provider selectable cards
        contentEl.querySelectorAll('.selectable-provider-card').forEach(function (card) {
          card.addEventListener('click', function () {
            var provId = card.getAttribute('data-provider-id');
            var targetProv = latestVerifiedProviders.find(function (p) { return p.id === provId; });
            if (!targetProv) return;

            setSelectedRescueTarget({
              type: 'verified',
              id: targetProv.id,
              name: targetProv.name,
              providerName: targetProv.name,
              osmShopName: null,
              phone: targetProv.phone,
              serviceTypes: targetProv.service_types,
              latitude: targetProv.latitude,
              longitude: targetProv.longitude,
              address: targetProv.address,
              rating: targetProv.rating,
              distanceKm: targetProv.distanceKm,
              isAvailable: targetProv.is_available,
              isOsmPartner: !!targetProv.osm_id,
              osmId: targetProv.osm_id || null
            });
          });

          card.addEventListener('keydown', function (e) {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              card.click();
            }
          });
        });
      }
    } catch (err) {
      if (querySeq !== activeProvidersQuerySeq) return;
      console.warn('⚠️ [Road Rescue Providers] Error querying verified providers:', err.message || err);
      contentEl.innerHTML =
        '<div class="nearby-providers-empty">' +
        '<p>Unable to load registered providers at this time. Please submit your request below.</p>' +
        '</div>';
    }
  }

  /**
   * Find an in-memory linked provider by canonical OSM ID.
   * Matches case-insensitively against registeredOsmPartners and latestVerifiedProviders.
   */
  function findLinkedPartner(osmId) {
    if (!osmId) return null;
    var norm = String(osmId).trim().toLowerCase();
    if (Array.isArray(registeredOsmPartners)) {
      var found = registeredOsmPartners.find(function (prov) {
        return prov.osm_id && (String(prov.osm_id).trim().toLowerCase() === norm);
      });
      if (found) return found;
    }
    if (Array.isArray(latestVerifiedProviders)) {
      var foundInVerified = latestVerifiedProviders.find(function (prov) {
        return prov.osm_id && (String(prov.osm_id).trim().toLowerCase() === norm);
      });
      if (foundInVerified) return foundInVerified;
    }
    return null;
  }

  /**
   * Resolve an OSM business to a genuine service_providers record by osm_id.
   * Checks in-memory cache first, then queries Supabase public.service_providers.
   */
  async function resolveProviderByOsmId(osmId) {
    if (!osmId) return null;
    var cached = findLinkedPartner(osmId);
    if (cached) return cached;

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) return null;

    try {
      var norm = String(osmId).trim().toLowerCase();
      var res = await supabase
        .from('service_providers')
        .select('id, name, service_types, latitude, longitude, address, is_available, rating, phone, osm_id')
        .ilike('osm_id', norm)
        .maybeSingle();

      if (res && res.data) {
        if (!registeredOsmPartners.some(function (p) { return p.id === res.data.id; })) {
          registeredOsmPartners.push(res.data);
        }
        return res.data;
      }
    } catch (err) {
      console.warn('⚠️ [Road Rescue] Error resolving provider by osm_id:', err);
    }
    return null;
  }

  /**
   * Render real-world nearby businesses from OpenStreetMap Overpass API
   */
  async function renderExternalPlaces(userLat, userLon, selectedService, radiusKm, querySeq) {
    var contentEl = document.getElementById('external-providers-list-content');
    if (!contentEl) return;

    // Show loading spinner if contentEl is empty or showing previous results
    if (!contentEl.querySelector('.external-providers-loading')) {
      var srvLoadingLabel = SERVICE_NAMES[selectedService] || 'Roadside Assistance';
      contentEl.innerHTML =
        '<div class="external-providers-loading">' +
        '<svg class="animate-spin" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>' +
        '<span>Searching real-world ' + escapeHtml(srvLoadingLabel) + ' places...</span>' +
        '</div>';
    }

    // Fetch all registered providers with non-null osm_id so linked partners
    // are resolved independently of distance radius or service filtering
    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (supabase) {
      try {
        var osmRes = await supabase
          .from('service_providers')
          .select('id, name, service_types, latitude, longitude, address, is_available, rating, phone, osm_id')
          .not('osm_id', 'is', null);

        if (osmRes && Array.isArray(osmRes.data)) {
          registeredOsmPartners = osmRes.data;
        }
      } catch (err) {
        console.warn('⚠️ [Road Rescue] Could not load OSM-linked providers:', err);
      }
    }

    var result = await fetchNearbyOverpassPlaces(userLat, userLon, selectedService, radiusKm);
    if (typeof querySeq !== 'undefined' && querySeq !== activeProvidersQuerySeq) {
      console.log('ℹ️ [Road Rescue Discovery] Discarding outdated response from querySeq ' + querySeq + ' (current: ' + activeProvidersQuerySeq + ')');
      return;
    }

    if (!result.success) {
      if (result.aborted) return;
      console.info('ℹ️ [Road Rescue Discovery] Overpass directory notice:', result.error, 'Condition:', result.condition);
      var errDetail = (result.condition === 'E')
        ? 'Directory service returned an unexpected response format.'
        : 'Directory mirrors are currently busy or unreachable.';
      contentEl.innerHTML =
        '<div class="external-providers-error" style="display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 16px;">' +
        '<div style="display: flex; align-items: center; gap: 8px;">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color: var(--color-neutral-400); flex-shrink: 0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/></svg>' +
        '<span>External directory is temporarily unreachable. ' + errDetail + ' You can still submit your rescue request with registered providers above.</span>' +
        '</div>' +
        '<button type="button" class="btn btn-outline btn-sm" onclick="window.RoadRescue.dashboard.retryExternalPlaces(true)" style="display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; font-weight: 500;">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>' +
        '↻ Retry Connection' +
        '</button>' +
        '</div>';
      return;
    }

    var places = result.places || [];

    // Update external markers on Leaflet map
    if (locationMap && typeof L !== 'undefined') {
      if (!externalMarkersGroup) {
        externalMarkersGroup = L.layerGroup().addTo(locationMap);
      } else {
        externalMarkersGroup.clearLayers();
      }

      places.forEach(function (place) {
        // Strict canonical OSM ID matching against registered providers (independent of distance/service filtering)
        var linkedPartner = findLinkedPartner(place.osmId);

        var isPartner = !!linkedPartner;
        var marker = L.circleMarker([place.latitude, place.longitude], {
          radius: isPartner ? 7 : 6,
          fillColor: isPartner ? '#38bdf8' : '#f59e0b',
          color: isPartner ? '#0284c7' : '#b45309',
          weight: isPartner ? 2 : 1.5,
          opacity: 1,
          fillOpacity: isPartner ? 0.85 : 0.8
        });

        var popupTag = isPartner
          ? '<div style="font-size: 10px; font-weight: 700; color: #0284c7; text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 2px;">★ Linked Road Rescue Partner (' + escapeHtml(place.osmId) + ')</div>'
          : '<div style="font-size: 10px; font-weight: 700; color: #d97706; text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 2px;">External Listing — Not Verified</div>';

        var popupTitle = isPartner ? (escapeHtml(place.name) + ' (via ' + escapeHtml(linkedPartner.name) + ')') : escapeHtml(place.name);
        var popupSub = isPartner
          ? 'In-App Dispatch Available &bull; ' + formatDistance(place.distanceKm)
          : escapeHtml(place.category) + ' &bull; ' + formatDistance(place.distanceKm);
        var popupRating = isPartner
          ? '<div style="font-size: 11px; color: #d97706; font-weight: 600; margin-top: 2px;">★ ' + (linkedPartner.rating ? Number(linkedPartner.rating).toFixed(1) : '5.0') + ' Verified</div>'
          : '';

        var popupContent =
          '<div style="font-family: var(--font-body, sans-serif); min-width: 150px; padding: 2px;">' +
          popupTag +
          '<div style="font-weight: 600; font-size: 13px; color: #0f172a; margin-bottom: 2px;">' + popupTitle + '</div>' +
          '<div style="font-size: 11px; color: #64748b; margin-bottom: 3px;">' + popupSub + '</div>' +
          '<div style="font-size: 11px; color: #475569; margin-bottom: 3px;">' + escapeHtml(place.address) + '</div>' +
          (place.phone ? '<div style="font-size: 11px; color: #0284c7; font-weight: 500; margin-top: 3px;">📞 ' + escapeHtml(place.phone) + '</div>' : '') +
          popupRating +
          '</div>';

        marker.bindPopup(popupContent);
        externalMarkersGroup.addLayer(marker);
      });
    }

    if (places.length === 0) {
      var emptyExplanation = (result.condition === 'C')
        ? 'Elements were found in the wider area, but none fell within your active ' + radiusKm + ' km radius for this category.'
        : 'No real-world nearby businesses found within ' + radiusKm + ' km for this category.';
      contentEl.innerHTML =
        '<div class="external-providers-empty" style="display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 16px;">' +
        '<p style="margin: 0;">' + emptyExplanation + '</p>' +
        '<button type="button" class="btn btn-outline btn-sm" onclick="window.RoadRescue.dashboard.retryExternalPlaces(true)" style="display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; font-weight: 500;">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>' +
        '↻ Refresh &amp; Retry Search' +
        '</button>' +
        '</div>';
      return;
    }

    latestExternalPlaces = places;
    var html = '';
    if (result.isStaleFallback) {
      html +=
        '<div class="external-stale-notice" style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: var(--radius-md); padding: 8px 12px; margin-bottom: 12px; font-size: 11px; color: #f59e0b; display: flex; align-items: center; justify-content: space-between; gap: 8px;">' +
        '<span>⚠️ Displaying cached directory listings (' + (result.staleAgeMinutes || 1) + 'm old) while external directory reconnects.</span>' +
        '<button type="button" class="btn btn-outline btn-sm" onclick="window.RoadRescue.dashboard.retryExternalPlaces(true)" style="padding: 2px 8px; font-size: 10px; height: auto;">↻ Retry Live</button>' +
        '</div>';
    }
    places.forEach(function (place) {
      // Strict canonical OSM ID matching against registered providers (independent of distance/service filtering)
      var linkedPartner = findLinkedPartner(place.osmId);

      var isPartner = !!linkedPartner;
      var cardId = isPartner ? linkedPartner.id : place.id;
      var isSelected = false;
      if (isPartner) {
        isSelected = (selectedRescueTarget && selectedRescueTarget.type === 'verified' && selectedRescueTarget.id === linkedPartner.id);
      } else {
        isSelected = (selectedRescueTarget && selectedRescueTarget.type === 'external' && selectedRescueTarget.id === place.id);
      }

      var phoneMarkup = place.phone
        ? '<div class="external-detail-item">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>' +
        '<span>Phone: ' + escapeHtml(place.phone) + '</span>' +
        '</div>'
        : '';

      var hoursMarkup = place.openingHours
        ? '<div class="external-detail-item">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' +
        '<span>Hours: ' + escapeHtml(place.openingHours) + '</span>' +
        '</div>'
        : '';

      var cardCallBtn = place.phone
        ? '<a href="tel:' + escapeHtml(place.phone) + '" class="btn-card-action call" onclick="event.stopPropagation();" title="Call directly">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>' +
        'Call Business' +
        '</a>'
        : '';

      var gmapsDirectionsUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(place.latitude) + ',' + encodeURIComponent(place.longitude);
      var cardDirectionsBtn =
        '<a href="' + gmapsDirectionsUrl + '" target="_blank" rel="noopener noreferrer" class="btn-card-action directions" onclick="event.stopPropagation();" title="Navigate in Google Maps">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>' +
        'Get Directions' +
        '</a>';

      var cardEnrollBtn = !isPartner
        ? '<a href="#/provider-apply?claim_osm=' + encodeURIComponent(place.osmId || '') + '&claim_name=' + encodeURIComponent(place.name || '') + '" class="btn-card-action enroll" onclick="event.stopPropagation();" title="Are you the owner? Register this workshop with Road Rescue to receive direct in-app dispatches">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>' +
        '<span>Own this shop? Partner with us</span>' +
        '</a>'
        : '';

      var tagsMarkup = isPartner
        ? '<span class="badge-partner">✓ Linked Road Rescue Partner</span>' +
        '<span class="badge-partner-dispatch">⚡ In-App Dispatch Enabled</span>' +
        '<span class="external-category-tag">' + escapeHtml(place.category) + '</span>'
        : '<span class="badge-external">OSM Public Directory — Not Linked</span>' +
        '<span class="external-category-tag">' + escapeHtml(place.category) + '</span>';

      var ratingOrMeta = isPartner
        ? '<span class="partner-verified-indicator">★ ' + (linkedPartner.rating ? Number(linkedPartner.rating).toFixed(1) : '5.0') + ' Registered Provider</span>'
        : '';

      var cardClass = 'external-provider-card selectable-external-card' +
        (isPartner ? ' linked-partner-card' : '') +
        (isSelected ? ' selected' : '');

      var displayName = place.name;
      var partnerSub = isPartner
        ? '<span class="partner-station-attribution" style="display:block;font-size:11px;font-weight:normal;color:var(--color-primary-light,#38bdf8);margin-top:2px;">Station: ' + escapeHtml(linkedPartner.name) + '</span>'
        : '';

      html +=
        '<div class="' + cardClass + '" data-partner-linked="' + (isPartner ? 'true' : 'false') + '" data-provider-id="' + (isPartner ? escapeHtml(linkedPartner.id) : '') + '" data-external-id="' + escapeHtml(place.id) + '" role="radio" aria-checked="' + (isSelected ? 'true' : 'false') + '" tabindex="0">' +
        '<input type="radio" class="provider-hidden-radio" name="rescue_provider_choice" value="' + escapeHtml(cardId) + '"' + (isSelected ? ' checked' : '') + ' tabindex="-1" aria-hidden="true">' +
        '<div class="provider-card-main">' +
        '<div class="provider-radio-indicator' + (isPartner ? '' : ' external') + '" aria-hidden="true">' +
        '<span class="provider-radio-inner-dot"></span>' +
        '</div>' +
        '<div style="flex: 1;">' +
        '<div class="external-card-header-row">' +
        '<h6 class="external-place-name">' + escapeHtml(displayName) + partnerSub + '</h6>' +
        '<div style="display: flex; align-items: center; gap: 8px;">' +
        ratingOrMeta +
        '<span class="provider-distance-badge">' + formatDistance(place.distanceKm) + '</span>' +
        '</div>' +
        '</div>' +
        '<div class="external-card-tags">' +
        tagsMarkup +
        '</div>' +
        '<div class="external-card-details">' +
        '<div class="external-detail-item">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' +
        '<span>' + escapeHtml(place.address) + '</span>' +
        '</div>' +
        phoneMarkup +
        hoursMarkup +
        '</div>' +
        '<div class="external-card-actions">' +
        cardCallBtn +
        cardDirectionsBtn +
        cardEnrollBtn +
        '</div>' +
        '</div>' +
        '</div>' +
        '</div>';
    });

    contentEl.innerHTML = html;

    // Attach click listeners to external selectable cards
    contentEl.querySelectorAll('.selectable-external-card').forEach(function (card) {
      card.addEventListener('click', async function () {
        var isPartnerAttr = card.getAttribute('data-partner-linked') === 'true';
        var placeId = card.getAttribute('data-external-id');
        var targetPlace = latestExternalPlaces.find(function (p) { return p.id === placeId; });
        if (!targetPlace) return;

        // Resolve linked partner independently of distance/service filtering
        var targetProv = findLinkedPartner(targetPlace.osmId);
        if (!targetProv && isPartnerAttr) {
          var provId = card.getAttribute('data-provider-id');
          if (provId) {
            targetProv = (Array.isArray(registeredOsmPartners) && registeredOsmPartners.find(function (p) { return p.id === provId; })) ||
              (Array.isArray(latestVerifiedProviders) && latestVerifiedProviders.find(function (p) { return p.id === provId; }));
          }
        }
        if (!targetProv && targetPlace.osmId) {
          targetProv = await resolveProviderByOsmId(targetPlace.osmId);
        }

        var isLinkedShop = !!targetProv || isPartnerAttr;

        if (isLinkedShop) {
          // Rule 6: Do not silently fall back to external when selecting a linked provider.
          // If the linked provider cannot be resolved or is ineligible, show a clear error.
          if (!targetProv) {
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Provider Resolution Error',
                message: 'Unable to resolve registered provider details for linked partner "' + targetPlace.name + '". Please try again or select another provider.',
                type: 'error',
                duration: 6000
              });
            }
            return;
          }

          if (targetProv.is_available === false) {
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Provider Unavailable',
                message: targetPlace.name + ' (' + targetProv.name + ') is currently marked unavailable for dispatches.',
                type: 'warning',
                duration: 6000
              });
            }
            return;
          }

          var serviceSelect = document.getElementById('request-service-select');
          var currentService = serviceSelect ? serviceSelect.value : 'general';
          if (!isProviderEligibleForService(targetProv.service_types, currentService)) {
            var serviceLabel = SERVICE_NAMES[currentService] || currentService;
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Service Not Offered',
                message: targetPlace.name + ' (' + targetProv.name + ') does not offer ' + serviceLabel + '. Please adjust your requested service or select another provider.',
                type: 'warning',
                duration: 6000
              });
            }
            return;
          }

          setSelectedRescueTarget({
            type: 'verified', // Directly activates the verified workflow!
            id: targetProv.id, // REAL service_providers.id UUID!
            name: targetPlace.name, // Display selected OSM shop name as target name!
            osmShopName: targetPlace.name,
            providerName: targetProv.name, // Registered provider name as attribution
            phone: targetProv.phone || targetPlace.phone,
            serviceTypes: targetProv.service_types,
            latitude: targetProv.latitude,
            longitude: targetProv.longitude,
            address: targetPlace.address || targetProv.address,
            rating: targetProv.rating,
            distanceKm: targetPlace.distanceKm,
            isAvailable: targetProv.is_available,
            isOsmPartner: true,
            osmId: targetPlace.osmId
          });
        } else {
          // Genuinely unlinked OSM business: keep on existing external-contact path
          setSelectedRescueTarget({
            type: 'external',
            id: targetPlace.id,
            osmId: targetPlace.osmId,
            name: targetPlace.name,
            category: targetPlace.category,
            phone: targetPlace.phone,
            openingHours: targetPlace.openingHours,
            latitude: targetPlace.latitude,
            longitude: targetPlace.longitude,
            address: targetPlace.address,
            distanceKm: targetPlace.distanceKm
          });
        }
      });

      card.addEventListener('keydown', function (e) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          card.click();
        }
      });
    });
  }

  /**
   * Safely query and render nearby registered providers and real-world external businesses
   */
  async function fetchAndRenderNearbyProviders() {
    var listContainer = document.getElementById('nearby-providers-list');
    if (!listContainer) return;

    // Check if user has valid confirmed breakdown coordinates within valid WGS84 bounds
    if (
      !capturedGpsCoords ||
      !isValidCoordinate(capturedGpsCoords.latitude, capturedGpsCoords.longitude)
    ) {
      if (providerMarkersGroup) {
        providerMarkersGroup.clearLayers();
      }
      if (externalMarkersGroup) {
        externalMarkersGroup.clearLayers();
      }
      listContainer.innerHTML =
        '<div class="nearby-providers-empty">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color: var(--color-neutral-400);"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>' +
        '<p>Set your breakdown location on the map above or click <strong>Use My Current Location</strong> to discover nearby roadside assistance providers.</p>' +
        '</div>';
      return;
    }

    var userLat = capturedGpsCoords.latitude;
    var userLon = capturedGpsCoords.longitude;

    activeProvidersQuerySeq++;
    var thisQuerySeq = activeProvidersQuerySeq;

    var serviceSelect = document.getElementById('request-service-select');
    var selectedService = serviceSelect ? serviceSelect.value : 'general';
    var serviceDisplayName = SERVICE_NAMES[selectedService] || 'Roadside Assistance';

    // Render structured layout with separate sections for Registered Providers and External Listings
    listContainer.innerHTML =
      '<div class="discovery-section verified-section">' +
      '<div class="discovery-section-header">' +
      '<div class="discovery-section-title-group">' +
      '<span class="verified-indicator-dot"></span>' +
      '<h5 class="discovery-section-title">Verified Road Rescue Providers</h5>' +
      '<span class="discovery-section-badge verified">In-App Dispatch</span>' +
      '</div>' +
      '<span class="discovery-section-hint">Within ' + nearbyRadiusKm + ' km</span>' +
      '</div>' +
      '<div id="verified-providers-list-content" class="discovery-section-body">' +
      '<div class="nearby-providers-loading">' +
      '<svg class="animate-spin" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>' +
      '<span>Checking verified providers within ' + nearbyRadiusKm + ' km...</span>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div class="discovery-section external-section">' +
      '<div class="discovery-section-header">' +
      '<div class="discovery-section-title-group">' +
      '<span class="external-indicator-dot"></span>' +
      '<h5 class="discovery-section-title">Real-World Nearby Businesses (OpenStreetMap)</h5>' +
      '<span class="discovery-section-badge external">External Directory</span>' +
      '</div>' +
      '<span class="discovery-section-hint">Within ' + nearbyRadiusKm + ' km</span>' +
      '</div>' +
      '<div class="external-disclaimer-banner" role="note">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="external-disclaimer-icon" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
      '<div class="external-disclaimer-text">' +
      '<strong>External listing — not verified by Road Rescue.</strong>' +
      '<span>These businesses are discovered via OpenStreetMap. They are not enrolled in the Road Rescue network and cannot accept in-app rescue requests. Contact or visit them directly if needed.</span>' +
      '</div>' +
      '</div>' +
      '<div id="external-providers-list-content" class="discovery-section-body">' +
      '<div class="external-providers-loading">' +
      '<svg class="animate-spin" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>' +
      '<span>Searching real-world ' + escapeHtml(serviceDisplayName) + ' places...</span>' +
      '</div>' +
      '</div>' +
      '<div class="osm-attribution">' +
      'Place &amp; directory data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> under ODbL via Overpass API.' +
      '</div>' +
      '</div>';

    // Concurrently trigger registered provider discovery and real-world OpenStreetMap search
    renderRegisteredProviders(userLat, userLon, selectedService, thisQuerySeq);
    renderExternalPlaces(userLat, userLon, selectedService, nearbyRadiusKm, thisQuerySeq);
  }

  /**
   * Manually retry or refresh external OpenStreetMap places search
   */
  function retryExternalPlaces(bypassCache) {
    if (bypassCache) {
      overpassCache = {};
    }
    if (!capturedGpsCoords || !isValidCoordinate(capturedGpsCoords.latitude, capturedGpsCoords.longitude)) {
      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'Location Required',
          message: 'Please set your breakdown location first to search nearby businesses.',
          type: 'warning',
          duration: 4000
        });
      }
      return;
    }

    // Abort previous in-flight request if user clicks retry
    if (activeOverpassAbortController) {
      try {
        activeOverpassAbortController.abort();
      } catch (_) {}
      activeOverpassAbortController = null;
    }

    var serviceSelect = document.getElementById('request-service-select');
    var selectedService = serviceSelect ? serviceSelect.value : 'general';

    var contentEl = document.getElementById('external-providers-list-content');
    if (contentEl) {
      var serviceDisplayName = SERVICE_NAMES[selectedService] || 'Roadside Assistance';
      contentEl.innerHTML =
        '<div class="external-providers-loading">' +
        '<svg class="animate-spin" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg>' +
        '<span>Refreshing real-world ' + escapeHtml(serviceDisplayName) + ' places...</span>' +
        '</div>';
    }

    activeProvidersQuerySeq++;
    renderExternalPlaces(capturedGpsCoords.latitude, capturedGpsCoords.longitude, selectedService, nearbyRadiusKm, activeProvidersQuerySeq);
  }

  // ── Reverse Geocoding Helper (OpenStreetMap Nominatim) ──────
  async function reverseGeocodeCoords(lat, lon) {
    var url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + encodeURIComponent(lat) + '&lon=' + encodeURIComponent(lon);
    try {
      var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 9000) : null;

      var res = await fetch(url, {
        method: 'GET',
        signal: controller ? controller.signal : undefined
      });

      if (timeoutId) clearTimeout(timeoutId);

      if (!res.ok) {
        console.warn('⚠️ [Road Rescue Geocoding] Nominatim HTTP error:', res.status, res.statusText);
        return null;
      }

      var data = await res.json();
      if (data && data.display_name && typeof data.display_name === 'string') {
        return data.display_name.trim();
      }
      return null;
    } catch (err) {
      console.warn('⚠️ [Road Rescue Geocoding] Reverse geocoding fetch error:', err.message || err);
      return null;
    }
  }

  // ── Forward Geocoding Search (OpenStreetMap Nominatim) ──────
  async function searchLocationNominatim(query) {
    if (!query || typeof query !== 'string' || query.trim().length < 3) {
      return [];
    }

    var cleanQuery = query.trim();
    var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&q=' + encodeURIComponent(cleanQuery) + '&addressdetails=1&limit=5';

    try {
      var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 7000) : null;

      var res = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        },
        signal: controller ? controller.signal : undefined
      });

      if (timeoutId) clearTimeout(timeoutId);

      if (!res.ok) {
        console.warn('⚠️ [Road Rescue Geocoding] Nominatim search HTTP error:', res.status, res.statusText);
        return null;
      }

      var data = await res.json();
      if (!Array.isArray(data)) {
        return null;
      }

      // Filter and format items with valid numeric coordinates
      var items = [];
      for (var i = 0; i < data.length; i++) {
        var raw = data[i];
        if (!raw) continue;
        var pLat = parseFloat(raw.lat);
        var pLon = parseFloat(raw.lon);
        if (!isValidCoordinate(pLat, pLon)) continue;

        var fullDisplay = (raw.display_name || '').trim();
        var rawName = (raw.name || '').trim();
        var primaryTitle = rawName;
        var subTitle = '';

        if (!primaryTitle) {
          var parts = fullDisplay.split(',');
          primaryTitle = (parts[0] || '').trim();
          subTitle = parts.slice(1).join(',').trim();
        } else {
          if (fullDisplay.indexOf(primaryTitle) === 0) {
            subTitle = fullDisplay.substring(primaryTitle.length).replace(/^[,\s]+/, '').trim();
          } else {
            subTitle = fullDisplay;
          }
        }

        var placeType = (raw.type || raw.category || 'Location').toLowerCase();
        var typeBadge = 'Place';
        if (placeType.indexOf('highway') !== -1 || placeType.indexOf('road') !== -1 || placeType.indexOf('street') !== -1) {
          typeBadge = 'Road';
        } else if (placeType.indexOf('city') !== -1 || placeType.indexOf('town') !== -1 || placeType.indexOf('village') !== -1) {
          typeBadge = 'City';
        } else if (placeType.indexOf('suburb') !== -1 || placeType.indexOf('neighbourhood') !== -1 || placeType.indexOf('residential') !== -1) {
          typeBadge = 'Area';
        } else if (placeType.indexOf('amenity') !== -1 || placeType.indexOf('shop') !== -1 || placeType.indexOf('tourism') !== -1) {
          typeBadge = 'Landmark';
        }

        items.push({
          placeId: String(raw.place_id || ('loc-' + i)),
          displayName: fullDisplay || primaryTitle,
          title: primaryTitle || fullDisplay || 'Location',
          subtitle: subTitle,
          lat: pLat,
          lon: pLon,
          type: placeType,
          badge: typeBadge
        });
      }

      return items;
    } catch (err) {
      console.warn('⚠️ [Road Rescue Geocoding] Nominatim search fetch error:', err.message || err);
      return null;
    }
  }

  function hideLocationSuggestions() {
    var container = document.getElementById('request-location-suggestions');
    var input = document.getElementById('request-location-input');
    if (container) {
      container.classList.add('hidden');
      container.innerHTML = '';
    }
    if (input) {
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    currentSearchSuggestions = [];
    selectedSuggestionIndex = -1;
  }

  function showLocationSuggestionsDropdown() {
    var container = document.getElementById('request-location-suggestions');
    var input = document.getElementById('request-location-input');
    if (container) {
      container.classList.remove('hidden');
    }
    if (input) {
      input.setAttribute('aria-expanded', 'true');
    }
  }

  function renderSearchLoading() {
    var container = document.getElementById('request-location-suggestions');
    if (!container) return;
    showLocationSuggestionsDropdown();
    container.innerHTML =
      '<div class="location-search-state location-search-loading" role="status">' +
      '<svg class="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/>' +
      '<line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/>' +
      '<line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/>' +
      '<line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/>' +
      '</svg>' +
      '<span>Searching matching locations...</span>' +
      '</div>';
  }

  function renderSearchEmpty(query) {
    var container = document.getElementById('request-location-suggestions');
    if (!container) return;
    showLocationSuggestionsDropdown();
    container.innerHTML =
      '<div class="location-search-state location-search-empty" role="status">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/>' +
      '</svg>' +
      '<span>No matching locations found for &ldquo;' + escapeHtml(query) + '&rdquo;. Try another landmark or street.</span>' +
      '</div>';
  }

  function renderSearchError() {
    var container = document.getElementById('request-location-suggestions');
    if (!container) return;
    showLocationSuggestionsDropdown();
    container.innerHTML =
      '<div class="location-search-state location-search-error" role="status">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>' +
      '</svg>' +
      '<span>Location search service unavailable. You can click on the map or use GPS.</span>' +
      '</div>';
  }

  function renderSearchResults(items) {
    var container = document.getElementById('request-location-suggestions');
    if (!container) return;

    currentSearchSuggestions = items || [];
    selectedSuggestionIndex = -1;

    if (!items || items.length === 0) {
      renderSearchEmpty('');
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      html +=
        '<div class="location-search-item" id="loc-suggestion-' + i + '" role="option" aria-selected="false" data-index="' + i + '" tabindex="-1">' +
        '<svg class="location-search-item-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />' +
        '<circle cx="12" cy="10" r="3" />' +
        '</svg>' +
        '<div class="location-search-item-content">' +
        '<div class="location-search-item-title">' + escapeHtml(it.title) + '</div>' +
        (it.subtitle ? '<div class="location-search-item-subtitle">' + escapeHtml(it.subtitle) + '</div>' : '') +
        '</div>' +
        '<span class="location-search-item-badge">' + escapeHtml(it.badge) + '</span>' +
        '</div>';
    }

    container.innerHTML = html;
    showLocationSuggestionsDropdown();
  }

  function updateSuggestionActiveState() {
    var container = document.getElementById('request-location-suggestions');
    var input = document.getElementById('request-location-input');
    if (!container) return;

    var itemEls = container.querySelectorAll('.location-search-item');
    for (var i = 0; i < itemEls.length; i++) {
      if (i === selectedSuggestionIndex) {
        itemEls[i].classList.add('active');
        itemEls[i].setAttribute('aria-selected', 'true');
        if (input) {
          input.setAttribute('aria-activedescendant', itemEls[i].id);
        }
        if (typeof itemEls[i].scrollIntoView === 'function') {
          itemEls[i].scrollIntoView({ block: 'nearest' });
        }
      } else {
        itemEls[i].classList.remove('active');
        itemEls[i].setAttribute('aria-selected', 'false');
      }
    }
    if (selectedSuggestionIndex === -1 && input) {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function selectLocationSuggestion(item) {
    if (!item) return;

    // Discard active and background requests
    activeSearchSeq++;
    activeGeocodeSeq++;
    if (searchDebounceTimer) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = null;
    }

    var locationInput = document.getElementById('request-location-input');
    var locationError = document.getElementById('request-location-error');
    var locationHint = document.getElementById('request-location-hint');

    // Update input value with chosen place's readable address
    var resolvedAddress = item.displayName || item.title;
    if (locationInput) {
      locationInput.value = resolvedAddress;
      locationInput.classList.remove('error');
      locationInput.classList.add('success');
    }

    if (locationError) {
      locationError.textContent = '';
      locationError.classList.add('hidden');
    }

    // Update coordinates, center/zoom map to selected location, update marker
    var latNum = parseFloat(Number(item.lat).toFixed(6));
    var lngNum = parseFloat(Number(item.lon).toFixed(6));

    onLocationSelected(latNum, lngNum, true, false);

    if (locationHint) {
      locationHint.innerHTML = '<span style="color: var(--color-success-400); font-weight: 600;">✓ Location Selected:</span> Lat ' + latNum + ', Lng ' + lngNum + ' (' + escapeHtml(item.title) + ')';
    }

    // Dismiss suggestions dropdown
    hideLocationSuggestions();
  }

  /**
   * Add or update draggable marker on Leaflet map
   */
  function setOrUpdateMarker(lat, lon, panTo) {
    if (!locationMap || typeof L === 'undefined') return;

    var latNum = parseFloat(Number(lat).toFixed(6));
    var lngNum = parseFloat(Number(lon).toFixed(6));

    if (!locationMarker) {
      locationMarker = L.marker([latNum, lngNum], {
        draggable: true,
        autoPan: true
      }).addTo(locationMap);

      locationMarker.on('dragend', function (event) {
        var pos = event.target.getLatLng();
        activeSearchSeq++;
        hideLocationSuggestions();
        onLocationSelected(pos.lat, pos.lng, false, true);
      });
    } else {
      locationMarker.setLatLng([latNum, lngNum]);
      if (!locationMap.hasLayer(locationMarker)) {
        locationMarker.addTo(locationMap);
      }
    }

    if (panTo) {
      locationMap.setView([latNum, lngNum], 16, { animate: true });
    }
  }

  /**
   * Central coordinator for user-selected breakdown location (GPS or Map click/drag)
   */
  function onLocationSelected(lat, lon, panTo, shouldReverseGeocode) {
    var latNum = parseFloat(Number(lat).toFixed(6));
    var lngNum = parseFloat(Number(lon).toFixed(6));

    capturedGpsCoords = {
      latitude: latNum,
      longitude: lngNum
    };

    setOrUpdateMarker(latNum, lngNum, panTo);

    // Refresh nearby providers for newly selected coordinates
    fetchAndRenderNearbyProviders();

    var mapStatus = document.getElementById('request-map-status');
    if (mapStatus) {
      mapStatus.innerHTML = '<span style="color: var(--color-success-400);">● Marker: ' + latNum + ', ' + lngNum + '</span>';
    }

    var locationHint = document.getElementById('request-location-hint');
    if (locationHint) {
      locationHint.innerHTML = '<span style="color: var(--color-success-400); font-weight: 600;">✓ Confirmed Breakdown Location:</span> Lat ' + latNum + ', Lng ' + lngNum + ' (Marker verified)';
    }

    if (shouldReverseGeocode) {
      activeGeocodeSeq++;
      var thisSeq = activeGeocodeSeq;

      var locationInput = document.getElementById('request-location-input');
      if (locationInput) {
        locationInput.placeholder = 'Resolving address from map pin...';
      }

      reverseGeocodeCoords(latNum, lngNum).then(function (resolvedAddress) {
        // Discard stale geocode if user picked a newer position or manually typed
        if (thisSeq !== activeGeocodeSeq || !capturedGpsCoords) {
          return;
        }

        if (resolvedAddress) {
          if (locationInput) {
            locationInput.value = resolvedAddress;
            locationInput.classList.remove('error');
            locationInput.classList.add('success');
          }
          var locationError = document.getElementById('request-location-error');
          if (locationError) {
            locationError.textContent = '';
            locationError.classList.add('hidden');
          }
          if (locationHint) {
            locationHint.innerHTML = '<span style="color: var(--color-success-400); font-weight: 600;">✓ Confirmed Location:</span> Lat ' + latNum + ', Lng ' + lngNum + ' (Address resolved via OpenStreetMap)';
          }
        } else {
          // Geocode failed: keep coordinates, prompt user without fabricating fake address
          if (locationInput && !locationInput.value) {
            locationInput.placeholder = 'GPS pin set (' + latNum + ', ' + lngNum + '). Enter street or landmark...';
          }
          if (locationHint) {
            locationHint.innerHTML = '<span style="color: var(--color-warning-400); font-weight: 600;">✓ Marker Active (' + latNum + ', ' + lngNum + '):</span> Address lookup unavailable — please enter street or landmark.';
          }
        }
      });
    }
  }

  /**
   * Initializes Leaflet map safely once
   */
  function initLocationMap() {
    var mapContainer = document.getElementById('request-location-map');
    if (!mapContainer) return;

    if (typeof L === 'undefined') {
      console.warn('⚠️ [Road Rescue Map] Leaflet library (L) is not loaded.');
      if (!mapContainer.dataset.fallbackRendered) {
        mapContainer.dataset.fallbackRendered = 'true';
        mapContainer.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--color-neutral-400);font-size:12px;padding:var(--space-4);text-align:center;">Interactive map preview unavailable. You can still enter your address or detect GPS location directly.</div>';
      }
      return;
    }

    if (locationMap) {
      invalidateLocationMapSize();
      return;
    }

    try {
      // Sensible default overview without placing a false location marker
      var defaultCenter = [20.5937, 78.9629];
      var defaultZoom = 5;

      if (capturedGpsCoords && typeof capturedGpsCoords.latitude === 'number' && typeof capturedGpsCoords.longitude === 'number') {
        defaultCenter = [capturedGpsCoords.latitude, capturedGpsCoords.longitude];
        defaultZoom = 16;
      }

      var osmTileLayer = L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, Tiles by <a href="https://www.hotosm.org/" target="_blank" rel="noopener">HOT</a>'
      });

      osmTileLayer.on('tileerror', function (err) {
        console.warn('⚠️ [Road Rescue Map] Map tile load warning:', err);
      });

      locationMap = L.map('request-location-map', {
        center: defaultCenter,
        zoom: defaultZoom,
        layers: [osmTileLayer],
        scrollWheelZoom: false
      });

      locationMap.on('focus', function () {
        locationMap.scrollWheelZoom.enable();
      });

      // If user had existing coordinates prior to map initialization, place marker
      if (capturedGpsCoords && typeof capturedGpsCoords.latitude === 'number' && typeof capturedGpsCoords.longitude === 'number') {
        setOrUpdateMarker(capturedGpsCoords.latitude, capturedGpsCoords.longitude, false);
      }

      // Map click handler to set/move marker
      locationMap.on('click', function (e) {
        if (!e || !e.latlng) return;
        activeSearchSeq++;
        hideLocationSuggestions();
        onLocationSelected(e.latlng.lat, e.latlng.lng, false, true);
      });

      invalidateLocationMapSize();
    } catch (err) {
      console.error('❌ [Road Rescue Map] Error initializing Leaflet map:', err);
      mapContainer.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--color-neutral-400);font-size:12px;padding:var(--space-4);text-align:center;">Interactive map could not be initialized. Address entry and GPS detection remain available.</div>';
    }
  }

  function invalidateLocationMapSize() {
    if (locationMap) {
      setTimeout(function () {
        if (locationMap) {
          locationMap.invalidateSize();
        }
      }, 100);
    }
  }

  function initRequestForm(preselectedService) {
    var form = document.getElementById('rescue-request-form');
    if (!form) return;

    // Initialize or invalidate interactive Leaflet map
    initLocationMap();
    invalidateLocationMapSize();

    // Check for optional coordinates passed in URL hash query (e.g. #/request?service=tyre&lat=15.485325&lon=78.479589)
    var hashStr = window.location.hash || '';
    var latMatch = hashStr.match(/[?&](?:lat|latitude)=([^&]+)/i);
    var lonMatch = hashStr.match(/[?&](?:lng|lon|longitude)=([^&]+)/i);
    if (latMatch && lonMatch) {
      var urlLat = parseFloat(latMatch[1]);
      var urlLon = parseFloat(lonMatch[1]);
      if (isValidCoordinate(urlLat, urlLon)) {
        onLocationSelected(urlLat, urlLon, true, true);
      }
    }

    var vehicle = getVehicle();

    var serviceSelect = document.getElementById('request-service-select');
    var vehicleTypeInput = document.getElementById('request-vehicle-type');
    var vehicleModelInput = document.getElementById('request-vehicle-model');
    var vehicleRegInput = document.getElementById('request-vehicle-reg');
    var locationInput = document.getElementById('request-location-input');
    var locationError = document.getElementById('request-location-error');
    var descInput = document.getElementById('request-desc-input');
    var detectLocBtn = document.getElementById('btn-detect-location');

    // Pre-populate service dropdown if provided
    if (serviceSelect && preselectedService) {
      var found = false;
      for (var i = 0; i < serviceSelect.options.length; i++) {
        if (serviceSelect.options[i].value.toLowerCase() === preselectedService.toLowerCase()) {
          serviceSelect.selectedIndex = i;
          found = true;
          break;
        }
      }
      if (!found) serviceSelect.value = 'general';
    }

    // Attach service dropdown change listener to refresh nearby providers
    if (serviceSelect && !serviceSelect.dataset.providerSyncAttached) {
      serviceSelect.dataset.providerSyncAttached = 'true';
      serviceSelect.addEventListener('change', function () {
        fetchAndRenderNearbyProviders();
      });
    }

    // Attach search radius dropdown listener
    var radiusSelect = document.getElementById('provider-radius-select');
    if (radiusSelect && !radiusSelect.dataset.listenerAttached) {
      radiusSelect.dataset.listenerAttached = 'true';
      radiusSelect.addEventListener('change', function () {
        nearbyRadiusKm = parseFloat(radiusSelect.value) || 15;
        fetchAndRenderNearbyProviders();
      });
    }

    // Render initial nearby providers state
    fetchAndRenderNearbyProviders();

    // Pre-populate vehicle details with active profile
    if (vehicleTypeInput) vehicleTypeInput.value = vehicle.type || 'SUV';
    if (vehicleModelInput) vehicleModelInput.value = vehicle.model || '';
    if (vehicleRegInput) vehicleRegInput.value = vehicle.regNumber || '';

    // Geolocation detection handler
    if (detectLocBtn && !detectLocBtn.dataset.listenerAttached) {
      detectLocBtn.dataset.listenerAttached = 'true';
      detectLocBtn.addEventListener('click', function (e) {
        e.preventDefault();
        activeSearchSeq++;
        hideLocationSuggestions();

        if (!navigator.geolocation) {
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Geolocation Unsupported',
              message: 'Your browser does not support Geolocation. Please type your breakdown location manually.',
              type: 'warning'
            });
          }
          return;
        }

        var origContent = detectLocBtn.innerHTML;
        detectLocBtn.innerHTML = '<svg class="animate-spin" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg> <span id="btn-detect-location-text">Detecting GPS location...</span>';
        detectLocBtn.disabled = true;

        navigator.geolocation.getCurrentPosition(
          async function (position) {
            try {
              var latNum = parseFloat(position.coords.latitude.toFixed(6));
              var lngNum = parseFloat(position.coords.longitude.toFixed(6));

              activeGeocodeSeq++;
              var thisSeq = activeGeocodeSeq;

              // Center map on detected location, add/move marker, update capturedGpsCoords
              onLocationSelected(latNum, lngNum, true, false);

              // Update loading message while geocoding
              detectLocBtn.innerHTML = '<svg class="animate-spin" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg> <span id="btn-detect-location-text">Resolving address...</span>';

              var resolvedAddress = await reverseGeocodeCoords(latNum, lngNum);

              // Only proceed if sequence matches and user hasn't manually invalidated
              if (thisSeq !== activeGeocodeSeq || !capturedGpsCoords) {
                return;
              }

              var locationHint = document.getElementById('request-location-hint');

              if (resolvedAddress) {
                if (locationInput) {
                  locationInput.value = resolvedAddress;
                  locationInput.classList.remove('error');
                  locationInput.classList.add('success');
                }
                if (locationError) {
                  locationError.textContent = '';
                  locationError.classList.add('hidden');
                }
                if (locationHint) {
                  locationHint.innerHTML = '<span style="color: var(--color-success-400); font-weight: 600;">✓ GPS Verified:</span> Lat ' + latNum + ', Lng ' + lngNum + ' (Address resolved via OpenStreetMap)';
                }

                if (window.RoadRescue.toast) {
                  window.RoadRescue.toast.show({
                    title: 'Location Detected',
                    message: 'Address resolved and GPS coordinates captured for dispatch.',
                    type: 'success',
                    duration: 5000
                  });
                }
              } else {
                // Reverse geocoding failed or rate-limited:
                // Retain valid GPS coordinates, do not set coordinates as street address, allow user manual entry
                if (locationInput) {
                  locationInput.classList.remove('error');
                  locationInput.placeholder = 'GPS captured. Enter street or landmark...';
                  if (locationInput.value.indexOf('Lat ') === 0) {
                    locationInput.value = '';
                  }
                  locationInput.focus();
                }
                if (locationHint) {
                  locationHint.innerHTML = '<span style="color: var(--color-warning-400); font-weight: 600;">✓ GPS Coordinates Active (' + latNum + ', ' + lngNum + '):</span> Address lookup unavailable — please type your street, highway, or landmark.';
                }

                if (window.RoadRescue.toast) {
                  window.RoadRescue.toast.show({
                    title: 'GPS Coordinates Captured',
                    message: 'GPS coordinates were captured successfully. Street address lookup was unavailable — please enter your breakdown address manually.',
                    type: 'info',
                    duration: 6500
                  });
                }
              }
            } catch (err) {
              console.error('❌ [Road Rescue Dashboard] Error processing geolocation position:', err);
            } finally {
              detectLocBtn.disabled = false;
              detectLocBtn.innerHTML = origContent;
            }
          },
          function (error) {
            detectLocBtn.disabled = false;
            detectLocBtn.innerHTML = origContent;

            var errorTitle = 'Location Detection Notice';
            var errorMsg = 'Location detection unavailable. Please enter your location manually.';

            if (error.code === error.PERMISSION_DENIED) {
              errorTitle = 'Location Permission Denied';
              errorMsg = 'Location access was denied. Please allow location permissions in your browser or type your breakdown address manually.';
            } else if (error.code === error.POSITION_UNAVAILABLE) {
              errorTitle = 'Location Unavailable';
              errorMsg = 'Device location position is currently unavailable. Please enter your breakdown location manually.';
            } else if (error.code === error.TIMEOUT) {
              errorTitle = 'Location Request Timed Out';
              errorMsg = 'GPS location request timed out. Please try again or enter your location manually.';
            }

            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: errorTitle,
                message: errorMsg,
                type: 'warning',
                duration: 6000
              });
            }
          },
          {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 30000
          }
        );
      });
    }

    // Invalidate stale GPS coordinates and trigger search when typing in location input
    if (locationInput && !locationInput.dataset.searchListenerAttached) {
      locationInput.dataset.searchListenerAttached = 'true';

      locationInput.addEventListener('input', function () {
        var query = locationInput.value;
        activeGeocodeSeq++; // invalidate any active or queued geocoding
        activeSearchSeq++;
        var thisSeq = activeSearchSeq;

        // Clear debounce timer if pending
        if (searchDebounceTimer) {
          clearTimeout(searchDebounceTimer);
          searchDebounceTimer = null;
        }

        // If user manually edited input, invalidate previously captured GPS coordinates and map pin
        if (capturedGpsCoords) {
          console.log('ℹ️ [Road Rescue Dashboard] Manual address edit detected; invalidating previously captured GPS coordinates and map pin to prevent coordinate mismatch.');
          capturedGpsCoords = null;
          if (locationMarker && locationMap) {
            locationMap.removeLayer(locationMarker);
            locationMarker = null;
          }
          if (providerMarkersGroup) {
            providerMarkersGroup.clearLayers();
          }
          if (externalMarkersGroup) {
            externalMarkersGroup.clearLayers();
          }
          var mapStatus = document.getElementById('request-map-status');
          if (mapStatus) {
            mapStatus.innerHTML = '<span style="color: var(--color-neutral-400);">Pin reset (manual entry)</span>';
          }
          var locationHint = document.getElementById('request-location-hint');
          if (locationHint) {
            locationHint.innerHTML = '<span style="color: var(--color-neutral-400);">Location entered manually. Select a suggestion below, click map, or use GPS to set coordinates.</span>';
          }
          fetchAndRenderNearbyProviders();
        }

        locationInput.classList.remove('success');
        if (locationError && query.trim()) {
          locationError.textContent = '';
          locationError.classList.add('hidden');
        }

        // If query is too short or empty, dismiss suggestions immediately
        if (query.trim().length < 3) {
          hideLocationSuggestions();
          return;
        }

        // Show immediate loading state in dropdown
        renderSearchLoading();

        // Debounce actual Nominatim search request (400ms) to respect usage policy
        searchDebounceTimer = setTimeout(async function () {
          if (thisSeq !== activeSearchSeq) return;
          var results = await searchLocationNominatim(query);
          if (thisSeq !== activeSearchSeq) return;

          if (results === null) {
            renderSearchError();
          } else if (results.length === 0) {
            renderSearchEmpty(query.trim());
          } else {
            renderSearchResults(results);
          }
        }, 400);
      });

      // Keyboard navigation for suggestions dropdown
      locationInput.addEventListener('keydown', function (e) {
        var container = document.getElementById('request-location-suggestions');
        var isDropdownVisible = container && !container.classList.contains('hidden');

        if (!isDropdownVisible) {
          return;
        }

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (currentSearchSuggestions.length > 0) {
            selectedSuggestionIndex = (selectedSuggestionIndex + 1) % currentSearchSuggestions.length;
            updateSuggestionActiveState();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (currentSearchSuggestions.length > 0) {
            selectedSuggestionIndex = (selectedSuggestionIndex - 1 + currentSearchSuggestions.length) % currentSearchSuggestions.length;
            updateSuggestionActiveState();
          }
        } else if (e.key === 'Enter') {
          if (selectedSuggestionIndex >= 0 && selectedSuggestionIndex < currentSearchSuggestions.length) {
            e.preventDefault(); // Prevent form submission
            selectLocationSuggestion(currentSearchSuggestions[selectedSuggestionIndex]);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          hideLocationSuggestions();
        } else if (e.key === 'Tab') {
          hideLocationSuggestions();
        }
      });
    }

    // Attach suggestions container delegation (mousedown to prevent input blur race)
    var suggestionsContainer = document.getElementById('request-location-suggestions');
    if (suggestionsContainer && !suggestionsContainer.dataset.listenerAttached) {
      suggestionsContainer.dataset.listenerAttached = 'true';

      suggestionsContainer.addEventListener('mousedown', function (e) {
        var itemEl = e.target.closest('.location-search-item');
        if (itemEl) {
          e.preventDefault();
          var idx = parseInt(itemEl.dataset.index, 10);
          if (!isNaN(idx) && currentSearchSuggestions[idx]) {
            selectLocationSuggestion(currentSearchSuggestions[idx]);
          }
        }
      });

      suggestionsContainer.addEventListener('mousemove', function (e) {
        var itemEl = e.target.closest('.location-search-item');
        if (itemEl) {
          var idx = parseInt(itemEl.dataset.index, 10);
          if (!isNaN(idx) && idx !== selectedSuggestionIndex) {
            selectedSuggestionIndex = idx;
            updateSuggestionActiveState();
          }
        }
      });
    }

    // Document click to close suggestions dropdown when clicked outside
    if (!document.body.dataset.locationSearchOutsideAttached) {
      document.body.dataset.locationSearchOutsideAttached = 'true';
      document.addEventListener('click', function (e) {
        var input = document.getElementById('request-location-input');
        var container = document.getElementById('request-location-suggestions');
        if (!container || container.classList.contains('hidden')) return;

        if (input && (input === e.target || input.contains(e.target))) {
          return;
        }
        if (container.contains(e.target)) {
          return;
        }
        hideLocationSuggestions();
      });
    }

    // Cancel button clears selected target
    var cancelBtn = document.getElementById('btn-cancel-request');
    if (cancelBtn && !cancelBtn.dataset.listenerAttached) {
      cancelBtn.dataset.listenerAttached = 'true';
      cancelBtn.addEventListener('click', function () {
        hideLocationSuggestions();
        clearSelectedRescueTarget();
      });
    }

    // Form submission
    if (!form.dataset.listenerAttached) {
      form.dataset.listenerAttached = 'true';
      form.addEventListener('submit', async function (e) {
        e.preventDefault();

        var serviceVal = serviceSelect ? serviceSelect.value : 'general';
        var vTypeVal = vehicleTypeInput ? vehicleTypeInput.value : 'SUV';
        var vModelVal = vehicleModelInput ? vehicleModelInput.value.trim() : '';
        var vRegVal = vehicleRegInput ? vehicleRegInput.value.trim() : '';
        var locVal = locationInput ? locationInput.value.trim() : '';
        var descVal = descInput ? descInput.value.trim() : '';

        var alertContainer = document.getElementById('request-form-alert');
        var submitBtn = document.getElementById('btn-submit-request');
        var submitText = document.getElementById('btn-submit-request-text');

        function hideFormAlert() {
          if (alertContainer) {
            alertContainer.innerHTML = '';
            alertContainer.classList.add('hidden');
          }
        }

        function showFormAlert(message) {
          if (!alertContainer) return;
          alertContainer.innerHTML =
            '<div class="form-alert-banner error" role="alert">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
            '<div>' +
            '<strong>Submission Failed</strong><br>' +
            escapeHtml(message) +
            '</div>' +
            '</div>';
          alertContainer.classList.remove('hidden');
          alertContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        hideFormAlert();

        var hasError = false;
        var firstInvalid = null;

        // Model validation
        if (!vModelVal) {
          if (vehicleModelInput) {
            vehicleModelInput.classList.add('error');
            if (!firstInvalid) firstInvalid = vehicleModelInput;
          }
          hasError = true;
        } else if (vehicleModelInput) {
          vehicleModelInput.classList.remove('error');
        }

        // Registration validation
        if (!vRegVal) {
          if (vehicleRegInput) {
            vehicleRegInput.classList.add('error');
            if (!firstInvalid) firstInvalid = vehicleRegInput;
          }
          hasError = true;
        } else if (vehicleRegInput) {
          vehicleRegInput.classList.remove('error');
        }

        // Location validation
        if (!locVal) {
          if (locationInput) {
            locationInput.classList.add('error');
            if (!firstInvalid) firstInvalid = locationInput;
          }
          if (locationError) {
            locationError.textContent = 'Please enter or detect your breakdown location.';
            locationError.classList.remove('hidden');
          }
          hasError = true;
        } else {
          if (locationInput) locationInput.classList.remove('error');
          if (locationError) {
            locationError.textContent = '';
            locationError.classList.add('hidden');
          }
        }

        if (hasError) {
          if (firstInvalid) firstInvalid.focus();
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Incomplete Request',
              message: 'Please fill in all required breakdown and vehicle details.',
              type: 'warning'
            });
          }
          return;
        }

        // 4. Duplicate submission check
        if (isSubmittingRescueRequest) {
          console.warn('⚠️ [Road Rescue Dashboard] Request submission already in flight.');
          return;
        }

        // 5. Pre-submission Target Validation
        var targetForSubmission = selectedRescueTarget ? Object.assign({}, selectedRescueTarget) : null;
        if (targetForSubmission && targetForSubmission.type === 'verified') {
          // Re-validate provider availability from verified providers list, OSM partners cache, or targeted resolution
          var targetProvRecord = (Array.isArray(latestVerifiedProviders) && latestVerifiedProviders.find(function (p) { return p.id === targetForSubmission.id; })) ||
            (Array.isArray(registeredOsmPartners) && registeredOsmPartners.find(function (p) { return p.id === targetForSubmission.id; }));
          if (!targetProvRecord && targetForSubmission.osmId) {
            targetProvRecord = await resolveProviderByOsmId(targetForSubmission.osmId);
          }

          if (targetForSubmission.isOsmPartner && !targetProvRecord) {
            showFormAlert('Selected linked provider "' + targetForSubmission.name + '" could not be verified in the provider network. Please select another provider or clear selection.');
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Provider Unavailable',
                message: 'Unable to resolve registration for "' + targetForSubmission.name + '".',
                type: 'error',
                duration: 6000
              });
            }
            return;
          }

          if (targetProvRecord && targetProvRecord.is_available === false) {
            showFormAlert('Selected provider "' + targetForSubmission.name + '" is currently marked unavailable. Please select another provider or clear selection to submit a general dispatch request.');
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Provider Unavailable',
                message: targetForSubmission.name + ' cannot accept requests right now.',
                type: 'error',
                duration: 6000
              });
            }
            return;
          }

          // Re-validate service compatibility
          var providerServices = (targetProvRecord && Array.isArray(targetProvRecord.service_types))
            ? targetProvRecord.service_types
            : targetForSubmission.serviceTypes;
          var offersService = Array.isArray(providerServices) && providerServices.indexOf(serviceVal) !== -1;
          if (!offersService) {
            var serviceLabel = SERVICE_NAMES[serviceVal] || serviceVal;
            showFormAlert('Selected provider "' + targetForSubmission.name + '" does not offer ' + serviceLabel + '. Please select another provider or adjust your requested service.');
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Service Incompatible',
                message: targetForSubmission.name + ' does not provide ' + serviceLabel + '.',
                type: 'warning',
                duration: 6000
              });
            }
            return;
          }
        }

        // 6. Format Incident Description with explicit provider linkage or external notice
        var formattedDesc = descVal;
        if (targetForSubmission) {
          if (targetForSubmission.type === 'verified') {
            if (targetForSubmission.isOsmPartner) {
              formattedDesc = '[Directed to Linked Road Rescue Partner: ' + targetForSubmission.name +
                (targetForSubmission.providerName && targetForSubmission.providerName !== targetForSubmission.name ? ' (Station: ' + targetForSubmission.providerName + ')' : '') +
                (targetForSubmission.osmId ? ' [OSM: ' + targetForSubmission.osmId + ']' : '') +
                ']\n' + (descVal || 'Incident reported via direct provider selection.');
            } else {
              formattedDesc = '[Directed to Verified Provider: ' + targetForSubmission.name + ' (ID: ' + targetForSubmission.id + ')]\n' + (descVal || 'Incident reported via direct provider selection.');
            }
          } else if (targetForSubmission.type === 'external') {
            var extDetails = targetForSubmission.name + ' (' + (targetForSubmission.category || 'Automotive Business') + ')';
            if (targetForSubmission.address) extDetails += ' - Address: ' + targetForSubmission.address;
            if (targetForSubmission.phone) extDetails += ' - Phone: ' + targetForSubmission.phone;
            formattedDesc = '[External Business Reference: ' + extDetails + ' (Not dispatched in-app)]\n' + (descVal || 'Breakdown recorded for external business contact.');
          }
        }

        isSubmittingRescueRequest = true;
        if (submitBtn) submitBtn.disabled = true;
        if (submitText) submitText.textContent = 'Submitting to Supabase...';

        try {
          var result = await createRescueRequest({
            service: serviceVal,
            vehicleType: vTypeVal,
            vehicleModel: vModelVal,
            regNumber: vRegVal,
            location: locVal,
            description: formattedDesc,
            latitude: capturedGpsCoords ? capturedGpsCoords.latitude : null,
            longitude: capturedGpsCoords ? capturedGpsCoords.longitude : null,
            selectedTarget: targetForSubmission
          });

          if (!result.success) {
            showFormAlert(result.error);
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Request Failed',
                message: result.error,
                type: 'error',
                duration: 6000
              });
            }
            return;
          }

          // Reset form inputs (preserve vehicle)
          if (locationInput) {
            locationInput.value = '';
            locationInput.classList.remove('success');
          }
          if (descInput) descInput.value = '';
          capturedGpsCoords = null;
          activeGeocodeSeq++;
          activeSearchSeq++;
          hideLocationSuggestions();
          if (locationMarker && locationMap) {
            locationMap.removeLayer(locationMarker);
            locationMarker = null;
          }
          if (providerMarkersGroup) {
            providerMarkersGroup.clearLayers();
          }
          if (externalMarkersGroup) {
            externalMarkersGroup.clearLayers();
          }
          var mapStatus = document.getElementById('request-map-status');
          if (mapStatus) {
            mapStatus.textContent = 'Click map or drag marker';
          }
          var locationHint = document.getElementById('request-location-hint');
          if (locationHint) {
            locationHint.textContent = 'Location data remains client-side and is never broadcast to external servers.';
          }

          // Clear selection state after successful submission
          clearSelectedRescueTarget();
          fetchAndRenderNearbyProviders();

          var confirmedTicketNum = result.data.request_number || ('RR-' + (result.data.id ? result.data.id.substring(0, 8).toUpperCase() : 'NEW'));

          // Display targeted confirmation toast based on submission routing
          if (window.RoadRescue.toast) {
            if (targetForSubmission && targetForSubmission.type === 'verified') {
              if (result.data && result.data.dispatch_error) {
                // Rescue request created in Supabase, but dispatch assignment failed
                window.RoadRescue.toast.show({
                  title: 'Request Created (Awaiting Assignment)',
                  message: 'Rescue Request #' + confirmedTicketNum + ' was registered, but direct dispatch to "' + targetForSubmission.name + '" could not be completed (' + result.data.dispatch_error + '). Your ticket remains Submitted in the queue for operations review.',
                  type: 'warning',
                  duration: 8500
                });
              } else {
                // Dispatch assignment created in Supabase awaiting provider review
                window.RoadRescue.toast.show({
                  title: 'Dispatch Assignment Created',
                  message: 'Rescue Request #' + confirmedTicketNum + ' was created and assigned to verified provider "' + targetForSubmission.name + '". Awaiting provider response in their dispatch console.',
                  type: 'success',
                  duration: 7000
                });
              }
            } else if (targetForSubmission && targetForSubmission.type === 'external') {
              window.RoadRescue.toast.show({
                title: 'External Request Logged',
                message: 'Request #' + confirmedTicketNum + ' logged for your records. Please contact ' + targetForSubmission.name + ' directly via phone or directions, as external businesses do not receive in-app dispatches.',
                type: 'info',
                duration: 8500
              });
            } else {
              window.RoadRescue.toast.show({
                title: 'Rescue Request Created',
                message: 'Request #' + confirmedTicketNum + ' has been registered in Supabase with status "Submitted".',
                type: 'success',
                duration: 6500
              });
            }
          }

          // Navigate to Dashboard
          if (window.RoadRescue.navigation) {
            window.RoadRescue.navigation.navigate('#/dashboard');
          }
        } finally {
          isSubmittingRescueRequest = false;
          if (submitBtn) submitBtn.disabled = false;
          updateSubmitButtonLabel();
        }
      });
    }
  }

  // ── Event Delegation & Filter Pills ───────────────────────────

  function initGlobalListeners() {
    document.addEventListener('click', function (e) {
      // 1. Filter pills click (works across dashboard & history)
      var filterBtn = e.target.closest('.filter-pill[data-filter]');
      if (filterBtn) {
        e.preventDefault();
        var status = filterBtn.getAttribute('data-filter');
        currentFilter = status;
        renderRequestsFeed();
        return;
      }

      // 2. Track Request / Details button
      var trackBtn = e.target.closest('.btn-track-request[data-request-id]');
      if (trackBtn) {
        e.preventDefault();
        var reqId = trackBtn.getAttribute('data-request-id');
        openRequestDetailsModal(reqId);
        return;
      }

      // 3. Quick Cancel button on request card
      var quickCancelBtn = e.target.closest('.btn-quick-cancel[data-request-id]');
      if (quickCancelBtn) {
        e.preventDefault();
        var cancelReqId = quickCancelBtn.getAttribute('data-request-id');
        var reqObj = userRequests.find(function (r) { return r.id === cancelReqId; });
        var ticketLabel = reqObj ? (reqObj.request_number || '#' + cancelReqId.substring(0, 8)) : 'this rescue request';
        if (window.confirm('Are you sure you want to cancel ' + ticketLabel + '?')) {
          cancelRescueRequest(cancelReqId);
        }
        return;
      }

      // 4. Modal Cancel button
      var modalCancelBtn = e.target.closest('#btn-cancel-active-request');
      if (modalCancelBtn) {
        e.preventDefault();
        var activeReqId = modalCancelBtn.getAttribute('data-request-id') || activeTrackingModalRequestId;
        if (activeReqId) {
          var targetReq = userRequests.find(function (r) { return r.id === activeReqId; });
          var label = targetReq ? (targetReq.request_number || '#' + activeReqId.substring(0, 8)) : 'this rescue request';
          if (window.confirm('Are you sure you want to cancel ' + label + '?')) {
            cancelRescueRequest(activeReqId);
          }
        }
        return;
      }

      // 5. Modal Refresh button
      var modalRefreshBtn = e.target.closest('#btn-refresh-tracking-modal');
      if (modalRefreshBtn) {
        e.preventDefault();
        if (activeTrackingModalRequestId) {
          loadUserRequests(true).then(function () {
            openRequestDetailsModal(activeTrackingModalRequestId, true);
          });
        }
        return;
      }

      // 6. Refresh buttons for dashboard & history
      var refreshFeedsBtn = e.target.closest('#btn-refresh-dashboard-requests, #btn-refresh-history');
      if (refreshFeedsBtn) {
        e.preventDefault();
        loadUserRequests(true);
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Live Refresh',
            message: 'Checking database for recent status updates...',
            type: 'info',
            duration: 2000
          });
        }
        return;
      }

      // 7. Reset sample requests button
      var resetBtn = e.target.closest('#btn-reset-demo-requests');
      if (resetBtn) {
        e.preventDefault();
        resetSampleRequests();
        renderDashboard();
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Demo Data Reset',
            message: 'Sample request history restored successfully.',
            type: 'info'
          });
        }
        return;
      }

      // 8. Logout action using Supabase Auth signOut
      var logoutBtn = e.target.closest('#dashboard-logout-btn, #logout-btn');
      if (logoutBtn) {
        e.preventDefault();
        teardownRequestsRealtimeAndPolling();
        if (window.RoadRescue.auth && typeof window.RoadRescue.auth.signOut === 'function') {
          window.RoadRescue.auth.signOut();
        } else {
          var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
          if (supabase) {
            supabase.auth.signOut();
          }
          setUser({ isLoggedIn: false, name: '', email: '', role: '', roleDisplay: '' });
          if (window.RoadRescue.navigation) {
            window.RoadRescue.navigation.navigate('#/login');
          }
        }
        return;
      }

      // 9. Service card "Request Help" buttons on landing page
      var serviceCardAction = e.target.closest('[data-action="request-demo"]');
      if (serviceCardAction) {
        var serviceType = serviceCardAction.getAttribute('data-service') || 'general';
        if (serviceType === 'sos') {
          return;
        }
        e.preventDefault();
        if (window.RoadRescue.navigation) {
          window.RoadRescue.navigation.navigate('#/request?service=' + encodeURIComponent(serviceType));
        }
        return;
      }
    });

    window.addEventListener('beforeunload', function () {
      teardownRequestsRealtimeAndPolling();
    });
  }

  // Helper escape
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ── Initialization ────────────────────────────────────────────

  function init() {
    updateHeaderAuthState();
    initVehicleModal();
    initGlobalListeners();
  }

  // Export public module
  window.RoadRescue.dashboard = {
    init: init,
    render: renderDashboard,
    renderHistory: renderHistory,
    openRequestDetailsModal: openRequestDetailsModal,
    cancelRescueRequest: cancelRescueRequest,
    teardownTracking: teardownRequestsRealtimeAndPolling,
    initRequestForm: initRequestForm,
    initLocationMap: initLocationMap,
    invalidateLocationMapSize: invalidateLocationMapSize,
    fetchAndRenderNearbyProviders: fetchAndRenderNearbyProviders,
    calculateHaversineDistance: calculateHaversineDistance,
    isValidCoordinate: isValidCoordinate,
    getVehicle: getVehicle,
    saveVehicle: saveVehicle,
    loadUserVehicle: loadUserVehicle,
    saveUserVehicle: saveUserVehicle,
    clearVehicleState: clearVehicleState,
    renderVehicleCard: renderVehicleCard,
    getUserVehicles: function () { return userVehicles.slice(); },
    getRequests: getRequests,
    loadUserRequests: loadUserRequests,
    createRescueRequest: createRescueRequest,
    clearRequestState: clearRequestState,
    renderRequestsFeed: renderRequestsFeed,
    saveRequest: saveRequest,
    resetSampleRequests: resetSampleRequests,
    getUser: getUser,
    setUser: setUser,
    updateHeaderAuthState: updateHeaderAuthState,
    getSelectedRescueTarget: function () { return selectedRescueTarget; },
    setSelectedRescueTarget: setSelectedRescueTarget,
    clearSelectedRescueTarget: clearSelectedRescueTarget,
    findLinkedPartner: findLinkedPartner,
    resolveProviderByOsmId: resolveProviderByOsmId,
    onLocationSelected: onLocationSelected,
    searchLocationNominatim: searchLocationNominatim,
    selectLocationSuggestion: selectLocationSuggestion,
    hideLocationSuggestions: hideLocationSuggestions,
    getCurrentSearchSuggestions: function () { return currentSearchSuggestions.slice(); },
    getCapturedGpsCoords: function () { return capturedGpsCoords ? Object.assign({}, capturedGpsCoords) : null; },
    setCapturedGpsCoords: function (coords) { capturedGpsCoords = coords ? Object.assign({}, coords) : null; },
    getRegisteredOsmPartners: function () { return registeredOsmPartners.slice(); },
    setRegisteredOsmPartners: function (list) { registeredOsmPartners = Array.isArray(list) ? list.slice() : []; },
    isProviderEligibleForService: isProviderEligibleForService,
    fetchNearbyOverpassPlaces: fetchNearbyOverpassPlaces,
    buildOverpassQuery: buildOverpassQuery,
    getOverpassEndpoints: getOverpassEndpoints,
    renderExternalPlaces: renderExternalPlaces,
    retryExternalPlaces: retryExternalPlaces,
    clearOverpassCache: function () { overpassCache = {}; },
    getOverpassCache: function () { return overpassCache; },
    getLastKnownGoodPlaces: function () { return Object.assign({}, lastKnownGoodPlaces); },
    setLastKnownGoodPlaces: function (cat, val) { lastKnownGoodPlaces[cat] = val; },
    getActiveOverpassAbortController: function () { return activeOverpassAbortController; },
    getIsExternalPlacesLoading: function () { return isExternalPlacesLoading; }
  };

})();
