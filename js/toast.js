/* ================================================================
   ROAD RESCUE SYSTEM — Toast Notification Module
   ================================================================
   Provides accessible, non-blocking toast notifications for user
   feedback, demo alerts, and operational messages.
   ================================================================ */

(function () {
  'use strict';

  // Initialize namespace
  window.RoadRescue = window.RoadRescue || {};

  var container = null;

  function getContainer() {
    if (!container) {
      container = document.getElementById('toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
      }
    }
    return container;
  }

  var iconPaths = {
    success: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    danger: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
    warning: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'
  };

  /**
   * Dismiss a toast notification with animation.
   * @param {HTMLElement} toast
   */
  function dismissToast(toast) {
    if (!toast || toast.dataset.dismissing === 'true') return;
    toast.dataset.dismissing = 'true';
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(function () {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }

  /**
   * Display a toast notification.
   * @param {Object} options
   * @param {string} options.title - Notification title
   * @param {string} [options.message] - Notification body
   * @param {string} [options.type='info'] - 'success' | 'danger' | 'warning' | 'info'
   * @param {number} [options.duration=4500] - Duration in ms before auto-dismiss (0 for persistent)
   */
  function showToast(options) {
    if (!options) return;
    var allowedTypes = { success: true, danger: true, error: true, warning: true, info: true };
    var rawType = String(options.type || 'info');
    var safeType = allowedTypes[rawType] ? (rawType === 'error' ? 'danger' : rawType) : 'info';
    var duration = typeof options.duration === 'number' ? options.duration : 4500;
    var targetContainer = getContainer();

    var toast = document.createElement('div');
    toast.className = 'toast toast-' + safeType;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    var iconSvg =
      '<svg class="toast-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      (iconPaths[safeType] || iconPaths.info) +
      '</svg>';

    var closeBtnHtml =
      '<button class="toast-close" type="button" aria-label="Close notification">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
      '</button>';

    // Static trusted chrome only; user/upstream text is assigned via textContent to prevent DOM XSS
    toast.innerHTML = iconSvg + '<div class="toast-content"></div>' + closeBtnHtml;

    var contentEl = toast.querySelector('.toast-content');
    var titleEl = document.createElement('div');
    titleEl.className = 'toast-title';
    titleEl.textContent = options.title != null ? String(options.title) : 'Notification';
    contentEl.appendChild(titleEl);

    if (options.message) {
      var msgEl = document.createElement('div');
      msgEl.className = 'toast-message';
      msgEl.textContent = String(options.message);
      contentEl.appendChild(msgEl);
    }

    targetContainer.appendChild(toast);

    var closeBtn = toast.querySelector('.toast-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        dismissToast(toast);
      });
    }

    if (duration > 0) {
      setTimeout(function () {
        dismissToast(toast);
      }, duration);
    }

    return toast;
  }

  // Export module
  window.RoadRescue.toast = {
    show: showToast,
    dismiss: dismissToast
  };

  // Global convenience alias
  window.showToast = showToast;
})();
