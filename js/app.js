/* ================================================================
   ROAD RESCUE SYSTEM — Application Bootstrap & Orchestrator
   ================================================================
   Main entry file. Wires together header effects, mobile menu drawer,
   service card interactions, demo request workflows, and placeholder
   preview forms.
   ================================================================ */

(function () {
  'use strict';

  window.RoadRescue = window.RoadRescue || {};

  // ── DOM References ──────────────────────────────────────────
  var header = document.getElementById('header');
  var mobileMenuToggle = document.getElementById('mobile-menu-toggle');
  var mobileNavOverlay = document.getElementById('mobile-nav-overlay');
  var mobileNav = document.getElementById('mobile-nav');
  var mobileNavClose = document.getElementById('mobile-nav-close');
  var userMenuTrigger = document.getElementById('user-menu-trigger');
  var userMenuDropdown = document.getElementById('user-menu-dropdown');

  // ── Header Scroll Effect ────────────────────────────────────
  function handleScroll() {
    if (!header) return;
    if (window.scrollY > 20) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  }

  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();

  // ── Mobile Menu Controls ────────────────────────────────────
  function openMobileNav() {
    if (mobileNav && mobileNavOverlay) {
      mobileNav.classList.add('active');
      mobileNavOverlay.classList.add('active');
      mobileNav.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      // Focus first link in mobile menu for accessibility
      var firstLink = mobileNav.querySelector('a, button');
      if (firstLink) firstLink.focus();
    }
  }

  function closeMobileNav() {
    if (mobileNav && mobileNavOverlay) {
      mobileNav.classList.remove('active');
      mobileNavOverlay.classList.remove('active');
      mobileNav.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
  }

  window.RoadRescue.openMobileNav = openMobileNav;
  window.RoadRescue.closeMobileNav = closeMobileNav;

  if (mobileMenuToggle) {
    mobileMenuToggle.addEventListener('click', openMobileNav);
  }

  if (mobileNavClose) {
    mobileNavClose.addEventListener('click', closeMobileNav);
  }

  if (mobileNavOverlay) {
    mobileNavOverlay.addEventListener('click', closeMobileNav);
  }

  // Close mobile nav on Escape key
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && mobileNav && mobileNav.classList.contains('active')) {
      closeMobileNav();
      if (mobileMenuToggle) mobileMenuToggle.focus();
    }
  });

  // ── User Menu Dropdown (When Available) ─────────────────────
  if (userMenuTrigger && userMenuDropdown) {
    userMenuTrigger.addEventListener('click', function (e) {
      e.stopPropagation();
      userMenuDropdown.classList.toggle('active');
    });

    document.addEventListener('click', function (e) {
      if (!userMenuDropdown.contains(e.target) && !userMenuTrigger.contains(e.target)) {
        userMenuDropdown.classList.remove('active');
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        userMenuDropdown.classList.remove('active');
      }
    });
  }

  // ── Service Card & Action Event Delegation ──────────────────
  var serviceDisplayNames = {
    towing: 'Towing Service',
    tyre: 'Tyre Change',
    battery: 'Battery Jump-Start',
    fuel: 'Fuel Delivery',
    mechanics: 'Nearby Mechanics',
    general: 'General Roadside Assistance'
  };

  document.addEventListener('click', function (e) {
    // 1. Service Demo Request buttons (hero, service cards, nearby list)
    var requestBtn = e.target.closest('[data-action="request-demo"]');
    if (requestBtn) {
      e.preventDefault();
      var serviceType = requestBtn.getAttribute('data-service') || 'general';
      if (window.RoadRescue.navigation) {
        window.RoadRescue.navigation.navigate('#/request?service=' + encodeURIComponent(serviceType));
      }
      return;
    }

    // 2. Emergency SOS Demo buttons (header SOS, hero SOS card, mobile nav)
    var sosBtn = e.target.closest('[data-action="sos-demo"]');
    if (sosBtn) {
      e.preventDefault();
      if (window.RoadRescue.modal) {
        window.RoadRescue.modal.open('sos-demo-modal', sosBtn);
      }
      return;
    }
  });

  // ── Demo Service Request Form Submission ────────────────────
  var confirmDemoBtn = document.getElementById('confirm-demo-request');
  if (confirmDemoBtn) {
    confirmDemoBtn.addEventListener('click', function (e) {
      e.preventDefault();
      var selectElem = document.getElementById('demo-service-select');
      var locationInput = document.getElementById('demo-location-input');
      var vehicleInput = document.getElementById('demo-vehicle-input');

      var serviceName = selectElem ? selectElem.options[selectElem.selectedIndex].text : 'Roadside Assistance';
      var location = locationInput && locationInput.value.trim() ? locationInput.value.trim() : 'Location auto-sensed';

      if (window.RoadRescue.modal) {
        window.RoadRescue.modal.close('service-demo-modal');
      }

      if (window.RoadRescue.toast) {
        window.RoadRescue.toast.show({
          title: 'Demo Request Received!',
          message: serviceName + ' request simulated for ' + location + '. Nearby dispatch provider unit notified (Front-end Demo).',
          type: 'success',
          duration: 5000
        });
      }
    });
  }

  // ── Authentication Initialization ─────────────────────────
  // Detailed form validation and accessible password toggles
  // are encapsulated in js/auth.js.

  // ── Progressive Web App (PWA): Service Worker & Install Flow ─
  function initPwa() {
    // 1. Service Worker Registration
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js')
          .then(function (registration) {
            console.log('[PWA] Service Worker registered with scope:', registration.scope);
            registration.addEventListener('updatefound', function () {
              var installingWorker = registration.installing;
              if (installingWorker) {
                installingWorker.addEventListener('statechange', function () {
                  if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    console.log('[PWA] New version available; will activate on next refresh.');
                  }
                });
              }
            });
          })
          .catch(function (error) {
            console.warn('[PWA] Service Worker registration failed:', error);
          });
      });
    }

    // 2. Install Prompt Controls
    var deferredInstallPrompt = null;
    var installBanner = document.getElementById('pwa-install-banner');
    var installBtn = document.getElementById('pwa-install-btn');
    var installDismissBtn = document.getElementById('pwa-install-dismiss-btn');
    var mobileNavInstallBtn = document.getElementById('mobile-nav-install-btn');

    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredInstallPrompt = e;

      if (mobileNavInstallBtn) {
        mobileNavInstallBtn.style.display = 'flex';
        mobileNavInstallBtn.classList.remove('hidden');
      }

      var lastDismissed = localStorage.getItem('pwa_install_dismissed');
      var isDismissedRecent = lastDismissed && (Date.now() - parseInt(lastDismissed, 10) < 7 * 24 * 60 * 60 * 1000);
      if (installBanner && !isDismissedRecent) {
        installBanner.classList.remove('hidden');
      }
    });

    function triggerInstall() {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then(function (choiceResult) {
        if (choiceResult && choiceResult.outcome === 'accepted') {
          console.log('[PWA] User accepted installation prompt');
        } else {
          console.log('[PWA] User dismissed installation prompt');
        }
        deferredInstallPrompt = null;
        if (installBanner) installBanner.classList.add('hidden');
        if (mobileNavInstallBtn) {
          mobileNavInstallBtn.style.display = 'none';
          mobileNavInstallBtn.classList.add('hidden');
        }
      });
    }

    if (installBtn) {
      installBtn.addEventListener('click', triggerInstall);
    }
    if (mobileNavInstallBtn) {
      mobileNavInstallBtn.addEventListener('click', triggerInstall);
    }
    if (installDismissBtn) {
      installDismissBtn.addEventListener('click', function () {
        if (installBanner) installBanner.classList.add('hidden');
        localStorage.setItem('pwa_install_dismissed', String(Date.now()));
      });
    }

    window.addEventListener('appinstalled', function () {
      console.log('[PWA] Road Rescue System successfully installed.');
      deferredInstallPrompt = null;
      if (installBanner) installBanner.classList.add('hidden');
      if (mobileNavInstallBtn) {
        mobileNavInstallBtn.style.display = 'none';
        mobileNavInstallBtn.classList.add('hidden');
      }
    });
  }

  // ── Application Initialization ──────────────────────────────
  function initApp() {
    if (window.RoadRescue.navigation) {
      window.RoadRescue.navigation.init();
    }
    if (window.RoadRescue.auth) {
      window.RoadRescue.auth.init();
    }
    if (window.RoadRescue.dashboard) {
      window.RoadRescue.dashboard.init();
    }
    initPwa();
    console.log('%c🚗 Road Rescue System', 'font-size: 20px; font-weight: bold; color: #f59e0b;');
    console.log('%cModular frontend architecture loaded. (Toast, Modal, Navigation, Auth, Dashboard, PWA, App Bootstrap)', 'color: #94a3b8;');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

})();
