/* ================================================================
   ROAD RESCUE SYSTEM — Navigation & Client-Side Router Module
   ================================================================
   Handles hash-based client-side routing, view switching, active
   navigation states, smooth scrolling, and accessible view transitions.
   ================================================================ */

(function () {
  'use strict';

  // Initialize namespace
  window.RoadRescue = window.RoadRescue || {};

  // All known page views inside #main-content
  var pageViews = {
    portalSelect: 'portal-select-page',
    landing: 'landing-page',
    services: 'services-page',
    history: 'history-page',
    login: 'login-page',
    providerLogin: 'provider-login-page',
    providerSignup: 'provider-signup-page',
    adminLogin: 'admin-login-page',
    adminRegister: 'admin-register-page',
    adminDashboard: 'admin-dashboard-page',
    register: 'register-page',
    dashboard: 'dashboard-page',
    dispatches: 'dispatches-page',
    request: 'request-page',
    providerApply: 'provider-apply-page',
    adminApplications: 'admin-applications-page'
  };

  /**
   * Switch the visible page view in #main-content.
   * @param {string} viewKey - 'landing' | 'services' | 'history' | 'login' | 'register' | 'dashboard' | 'request'
   */
  function switchView(viewKey) {
    var targetId = pageViews[viewKey] || pageViews.landing;

    // Clean up Realtime subscriptions and background polling when leaving tracking views
    if (viewKey !== 'dashboard' && viewKey !== 'history' && viewKey !== 'dispatches') {
      if (window.RoadRescue.dashboard && typeof window.RoadRescue.dashboard.teardownTracking === 'function') {
        window.RoadRescue.dashboard.teardownTracking();
      }
    }

    Object.keys(pageViews).forEach(function (key) {
      var elem = document.getElementById(pageViews[key]);
      if (elem) {
        if (pageViews[key] === targetId) {
          elem.classList.remove('hidden');
          // Focus heading for accessibility if available
          var heading = elem.querySelector('h1');
          if (heading) {
            heading.setAttribute('tabindex', '-1');
            heading.focus();
          }
        } else {
          elem.classList.add('hidden');
        }
      }
    });
  }

  /**
   * Update active classes across desktop and mobile navigation menus.
   * @param {string} activeNav - 'home' | 'services' | 'history' | 'login' | 'register' | ''
   */
  function updateNavIndicators(activeNav) {
    // Desktop links
    document.querySelectorAll('.nav-link[data-nav]').forEach(function (link) {
      if (link.getAttribute('data-nav') === activeNav) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      } else {
        link.classList.remove('active');
        link.removeAttribute('aria-current');
      }
    });

    // Mobile links
    document.querySelectorAll('.mobile-nav-link[data-nav]').forEach(function (link) {
      if (link.getAttribute('data-nav') === activeNav) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      } else {
        link.classList.remove('active');
        link.removeAttribute('aria-current');
      }
    });
  }

  /**
   * Check whether the user has a valid authenticated session before allowing access
   * to protected driver routes (dashboard and rescue requests).
   * @param {Function} callback - function(isAuthenticated: boolean)
   */
  function checkProtectedAccess(callback) {
    var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
    if (user && user.isLoggedIn) {
      callback(true);
      return;
    }

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      callback(false);
      return;
    }

    // Verify session asynchronously to allow session restoration on refresh
    supabase.auth.getSession().then(function (res) {
      if (res.data && res.data.session && res.data.session.user) {
        if (window.RoadRescue.auth && typeof window.RoadRescue.auth.verifyAndSyncProfile === 'function') {
          window.RoadRescue.auth.verifyAndSyncProfile(res.data.session.user).then(function (verified) {
            callback(!!verified);
          }).catch(function () {
            callback(false);
          });
        } else {
          callback(true);
        }
      } else {
        callback(false);
      }
    }).catch(function () {
      callback(false);
    });
  }

  /**
   * Toggles header navigation visibility between:
   * - User Portal (Home, Services, Dashboard, History)
   * - Admin Portal Administrator Workspace (Admin Dashboard, Provider Management, Dispatch Management)
   * - Admin Portal Service Provider Workspace (Dispatches Console, Operating Station)
   * @param {string} portal - 'user' | 'admin' | 'provider' | 'select'
   */
  function updatePortalHeader(portal) {
    var adminBadge = document.getElementById('header-admin-badge');
    var isCurrentAdmin = portal === 'admin';
    var isCurrentProvider = portal === 'provider';

    // Show or hide workspace badge in logo
    if (adminBadge) {
      if (isCurrentAdmin) {
        adminBadge.textContent = 'Admin Portal';
        adminBadge.classList.remove('hidden', 'provider-badge');
      } else if (isCurrentProvider) {
        adminBadge.textContent = 'Service Provider Portal';
        adminBadge.classList.remove('hidden');
        adminBadge.classList.add('provider-badge');
      } else {
        adminBadge.classList.add('hidden');
        adminBadge.classList.remove('provider-badge');
      }
    }

    // Toggle User Portal (Driver) navigation items
    document.querySelectorAll('.user-nav-item').forEach(function (el) {
      if (isCurrentAdmin || isCurrentProvider) {
        el.classList.add('hidden');
      } else {
        el.classList.remove('hidden');
      }
    });

    // Toggle Admin Portal (Administrator) navigation items
    document.querySelectorAll('.admin-nav-item').forEach(function (el) {
      if (isCurrentAdmin) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });

    // Toggle Provider Workspace navigation items
    document.querySelectorAll('.provider-nav-item').forEach(function (el) {
      if (isCurrentProvider) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });
  }

  /**
   * Check whether the user has a valid authenticated session AND administrator privileges
   * before allowing access to Admin Portal routes.
   * @param {Function} callback - function(isAdmin: boolean, verifiedUser: Object|null)
   */
  function checkAdminProtectedAccess(callback) {
    var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
    if (user && user.isLoggedIn && user.role === 'admin') {
      callback(true, user);
      return;
    }

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) {
      callback(false, null);
      return;
    }

    supabase.auth.getSession().then(function (res) {
      if (res.data && res.data.session && res.data.session.user) {
        if (window.RoadRescue.auth && typeof window.RoadRescue.auth.verifyAndSyncProfile === 'function') {
          window.RoadRescue.auth.verifyAndSyncProfile(res.data.session.user).then(function (verified) {
            callback(!!(verified && verified.role === 'admin'), verified);
          }).catch(function () {
            callback(false, null);
          });
        } else {
          callback(false, null);
        }
      } else {
        callback(false, null);
      }
    }).catch(function () {
      callback(false, null);
    });
  }

  /**
   * Initialize clickable & keyboard-accessible portal cards
   */
  function initPortalCards() {
    var userCard = document.getElementById('portal-card-user');
    var providerCard = document.getElementById('portal-card-provider');
    var adminCard = document.getElementById('portal-card-admin');

    if (userCard && !userCard.dataset.attached) {
      userCard.dataset.attached = 'true';
      userCard.addEventListener('click', function (e) {
        if (e.target.closest('a, button')) return;
        navigate('#/login');
      });
      userCard.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate('#/login');
        }
      });
    }

    if (providerCard && !providerCard.dataset.attached) {
      providerCard.dataset.attached = 'true';
      providerCard.addEventListener('click', function (e) {
        if (e.target.closest('a, button')) return;
        navigate('#/provider-login');
      });
      providerCard.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate('#/provider-login');
        }
      });
    }

    if (adminCard && !adminCard.dataset.attached) {
      adminCard.dataset.attached = 'true';
      adminCard.addEventListener('click', function (e) {
        if (e.target.closest('a, button')) return;
        navigate('#/admin/login');
      });
      adminCard.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate('#/admin/login');
        }
      });
    }
  }

  /**
   * Route handler triggered on page load and hashchange.
   */
  function handleRoute() {
    var rawHash = window.location.hash || '#/';
    var path = rawHash.replace(/^#\/?/, '').toLowerCase();

    // Close mobile nav drawer if open
    if (window.RoadRescue.closeMobileNav) {
      window.RoadRescue.closeMobileNav();
    }

    // Portal Selection Entry Point
    if (path === 'portal-select' || path === 'portals') {
      switchView('portalSelect');
      updateNavIndicators('');
      updatePortalHeader('select');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      initPortalCards();
      return;
    }

    // Default route: When opening app without active session, show Portal Selection screen
    if (path === '' || path === '/') {
      checkProtectedAccess(function (isAuth) {
        var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
        if (!isAuth || !user || !user.isLoggedIn) {
          switchView('portalSelect');
          updateNavIndicators('');
          updatePortalHeader('select');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          initPortalCards();
          return;
        }

        // Active session exists: route to authorized portal
        if (user.role === 'admin') {
          navigate('#/admin/dashboard');
          return;
        }

        if (user.role === 'provider') {
          navigate('#/dispatches');
          return;
        }

        // Standard Driver/User session
        switchView('landing');
        updateNavIndicators('home');
        updatePortalHeader('user');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      return;
    }

    // Explicit User Portal Home
    if (path === 'home') {
      switchView('landing');
      updateNavIndicators('home');
      updatePortalHeader('user');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (path === 'services') {
      switchView('services');
      updateNavIndicators('services');
      updatePortalHeader('user');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (path === 'history') {
      checkProtectedAccess(function (isAuth) {
        if (!isAuth) {
          switchView('login');
          updateNavIndicators('');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Sign In Required',
              message: 'Please sign in to view and track your rescue requests.',
              type: 'info',
              duration: 4000
            });
          }
          return;
        }

        switchView('history');
        updateNavIndicators('history');
        updatePortalHeader('user');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.RoadRescue.dashboard && typeof window.RoadRescue.dashboard.renderHistory === 'function') {
          window.RoadRescue.dashboard.renderHistory();
        }
      });
      return;
    }

    if (path === 'login') {
      switchView('login');
      updateNavIndicators('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (path === 'register') {
      switchView('register');
      updateNavIndicators('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (path === 'provider-login' || path === 'provider/login') {
      switchView('providerLogin');
      updateNavIndicators('');
      updatePortalHeader('provider');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (window.RoadRescue.auth && typeof window.RoadRescue.auth.initProviderLoginForm === 'function') {
        window.RoadRescue.auth.initProviderLoginForm();
      }
      return;
    }

    if (path === 'provider-signup' || path === 'provider/signup') {
      switchView('providerSignup');
      updateNavIndicators('');
      updatePortalHeader('provider');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (window.RoadRescue.auth && typeof window.RoadRescue.auth.initProviderSignupForm === 'function') {
        window.RoadRescue.auth.initProviderSignupForm();
      }
      return;
    }

    // Protected Route: Driver Dashboard
    if (path === 'dashboard' || path.indexOf('dashboard') === 0) {
      checkProtectedAccess(function (isAuth) {
        if (!isAuth) {
          switchView('login');
          updateNavIndicators('');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Sign In Required',
              message: 'Please sign in to access your driver dashboard.',
              type: 'info',
              duration: 4000
            });
          }
          return;
        }

        switchView('dashboard');
        updateNavIndicators('dashboard');
        updatePortalHeader('user');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.render();
        }
      });
      return;
    }

    // Protected Route: Provider Dispatches Console (Verified Providers Only)
    if (path === 'dispatches' || path === 'provider-dispatches' || path === 'provider-station' || path.indexOf('dispatches') === 0 || path.indexOf('provider-dispatches') === 0) {
      checkProtectedAccess(function (isAuth) {
        if (!isAuth) {
          switchView('providerLogin');
          updateNavIndicators('');
          updatePortalHeader('provider');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Provider Sign In Required',
              message: 'Please sign in with your provider credentials to access the dispatches console.',
              type: 'info',
              duration: 4000
            });
          }
          return;
        }

        var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
        // Verify provider role permission — drivers cannot access provider dispatches
        if (user && user.isLoggedIn && user.role !== 'provider' && user.role !== 'admin') {
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Provider Access Only',
              message: 'This console is reserved for verified service providers.',
              type: 'warning',
              duration: 4500
            });
          }
          window.location.hash = '#/dashboard';
          return;
        }

        switchView('dispatches');
        if (user && user.role === 'admin') {
          updatePortalHeader('admin');
          updateNavIndicators('admin-dispatches');
        } else {
          updatePortalHeader('provider');
          updateNavIndicators(path === 'provider-station' ? 'provider-station' : 'dispatches');
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.RoadRescue.provider && typeof window.RoadRescue.provider.initProviderDispatches === 'function') {
          window.RoadRescue.provider.initProviderDispatches();
        }
      });
      return;
    }

    // Protected Route: Rescue Request Form
    if (path === 'request' || path.indexOf('request') === 0) {
      checkProtectedAccess(function (isAuth) {
        if (!isAuth) {
          switchView('login');
          updateNavIndicators('');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Sign In Required',
              message: 'Please sign in to submit roadside rescue requests.',
              type: 'info',
              duration: 4000
            });
          }
          return;
        }

        switchView('request');
        updateNavIndicators('dashboard');
        updatePortalHeader('user');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Extract optional service query parameter
        var serviceMatch = rawHash.match(/[?&]service=([^&]+)/i);
        var serviceParam = serviceMatch ? decodeURIComponent(serviceMatch[1]) : '';
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.initRequestForm(serviceParam);
        }
      });
      return;
    }



    // Provider Onboarding: Application & Status Form
    if (path === 'provider-apply' || path.indexOf('provider-apply') === 0 || path === 'apply') {
      switchView('providerApply');
      updateNavIndicators('provider-apply');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (window.RoadRescue.provider && typeof window.RoadRescue.provider.initProviderApplyPage === 'function') {
        window.RoadRescue.provider.initProviderApplyPage();
      }
      return;
    }

    // Administrator Portal: Dedicated Admin Login
    if (path === 'admin/login' || path === 'admin-login') {
      var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
      if (user && user.isLoggedIn && user.role === 'admin') {
        navigate('#/admin/dashboard');
        return;
      }

      switchView('adminLogin');
      updateNavIndicators('');
      updatePortalHeader('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (window.RoadRescue.auth && typeof window.RoadRescue.auth.initAdminLoginForm === 'function') {
        window.RoadRescue.auth.initAdminLoginForm();
      }
      return;
    }

    // Administrator Portal: Dedicated Admin Registration / Request
    if (path === 'admin/register' || path === 'admin-register') {
      var user = window.RoadRescue.dashboard ? window.RoadRescue.dashboard.getUser() : null;
      if (user && user.isLoggedIn && user.role === 'admin') {
        navigate('#/admin/dashboard');
        return;
      }

      switchView('adminRegister');
      updateNavIndicators('');
      updatePortalHeader('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (window.RoadRescue.admin && typeof window.RoadRescue.admin.initAdminRegisterForm === 'function') {
        window.RoadRescue.admin.initAdminRegisterForm();
      }
      return;
    }

    // Administrator Workspace: Dashboard
    if (path === 'admin/dashboard' || path === 'admin-dashboard' || path === 'admin') {
      checkAdminProtectedAccess(function (isAdmin, verifiedUser) {
        if (!isAdmin) {
          if (verifiedUser && verifiedUser.isLoggedIn) {
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Access Denied',
                message: 'Only authorized administrators can access the Admin Portal dashboard.',
                type: 'error',
                duration: 4500
              });
            }
            if (verifiedUser.role === 'provider') {
              navigate('#/dispatches');
            } else {
              navigate('#/dashboard');
            }
          } else {
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Sign In Required',
                message: 'Administrator authentication required.',
                type: 'info',
                duration: 4000
              });
            }
            navigate('#/admin/login');
          }
          return;
        }

        switchView('adminDashboard');
        updateNavIndicators('admin-dashboard');
        updatePortalHeader('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.RoadRescue.admin && typeof window.RoadRescue.admin.initAdminDashboard === 'function') {
          window.RoadRescue.admin.initAdminDashboard();
        }
      });
      return;
    }

    // Administrator Workspace: Provider Management
    if (path === 'admin/providers' || path === 'admin-applications' || path.indexOf('admin-applications') === 0) {
      checkAdminProtectedAccess(function (isAdmin, verifiedUser) {
        if (!isAdmin) {
          if (verifiedUser && verifiedUser.isLoggedIn) {
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Access Denied',
                message: 'Only authorized administrators can access provider applications.',
                type: 'error',
                duration: 4500
              });
            }
            if (verifiedUser.role === 'provider') {
              navigate('#/dispatches');
            } else {
              navigate('#/dashboard');
            }
          } else {
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Sign In Required',
                message: 'Administrator authentication required.',
                type: 'info',
                duration: 4000
              });
            }
            navigate('#/admin/login');
          }
          return;
        }

        switchView('adminApplications');
        updateNavIndicators('admin-providers');
        updatePortalHeader('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.RoadRescue.provider && typeof window.RoadRescue.provider.initAdminApplicationsPage === 'function') {
          window.RoadRescue.provider.initAdminApplicationsPage();
        }
      });
      return;
    }

    // Administrator Workspace: Dispatch Management
    if (path === 'admin/dispatches') {
      checkAdminProtectedAccess(function (isAdmin, verifiedUser) {
        if (!isAdmin) {
          if (verifiedUser && verifiedUser.isLoggedIn) {
            if (verifiedUser.role === 'provider') {
              // Service providers route directly to their integrated provider workspace
              navigate('#/dispatches');
              return;
            }
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Access Denied',
                message: 'Only authorized administrators can access dispatch management.',
                type: 'error',
                duration: 4500
              });
            }
            navigate('#/dashboard');
          } else {
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Sign In Required',
                message: 'Administrator authentication required.',
                type: 'info',
                duration: 4000
              });
            }
            navigate('#/admin/login');
          }
          return;
        }

        switchView('dispatches');
        updateNavIndicators('admin-dispatches');
        updatePortalHeader('admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.RoadRescue.provider && typeof window.RoadRescue.provider.initProviderDispatches === 'function') {
          window.RoadRescue.provider.initProviderDispatches();
        }
      });
      return;
    }

    if (path === 'sos') {
      switchView('landing');
      updateNavIndicators('home');
      updatePortalHeader('user');
      if (window.RoadRescue.modal) {
        window.RoadRescue.modal.open('sos-demo-modal');
      }
      return;
    }

    // Fallback for unmapped routes
    switchView('landing');
    updateNavIndicators('home');
    updatePortalHeader('user');
  }

  /**
   * Programmatic navigation.
   * @param {string} hash - Route hash like '#/history'
   */
  function navigate(hash) {
    if (window.location.hash === hash) {
      handleRoute();
    } else {
      window.location.hash = hash;
    }
  }

  // ── Navigation Click Interceptor ──────────────────────────
  document.addEventListener('click', function (e) {
    // Intercept "Explore Services" or anchor links targeting #services
    var servicesAnchor = e.target.closest('a[href="#services"]');
    if (servicesAnchor) {
      e.preventDefault();
      navigate('#/services');
      return;
    }

    // Intercept internal anchor links on landing page like #how-it-works, #trust
    var sectionAnchor = e.target.closest('a[href^="#"]:not([href^="#/"])');
    if (sectionAnchor) {
      var targetId = sectionAnchor.getAttribute('href');
      if (targetId && targetId.length > 1) {
        var targetSection = document.querySelector(targetId);
        if (targetSection) {
          e.preventDefault();
          // Ensure landing page is visible
          switchView('landing');
          targetSection.scrollIntoView({ behavior: 'smooth' });
        }
      }
    }
  });

  // Listen to hash changes
  window.addEventListener('hashchange', handleRoute);

  // Export module
  window.RoadRescue.navigation = {
    init: handleRoute,
    navigate: navigate,
    switchView: switchView,
    updateNavIndicators: updateNavIndicators,
    updatePortalHeader: updatePortalHeader,
    checkProtectedAccess: checkProtectedAccess,
    checkAdminProtectedAccess: checkAdminProtectedAccess,
    initPortalCards: initPortalCards
  };
})();
