/* ================================================================
   ROAD RESCUE SYSTEM — Modal Dialog Module
   ================================================================
   Manages accessible dialog overlays, backdrop clicks, Escape key
   dismissal, and keyboard focus restoration.
   ================================================================ */

(function () {
  'use strict';

  // Initialize namespace
  window.RoadRescue = window.RoadRescue || {};

  var lastFocusedElement = null;

  /**
   * Open a modal dialog by ID.
   * @param {string} modalId - Element ID of the modal overlay
   * @param {HTMLElement} [triggerElement] - The element that triggered the modal
   */
  function openModal(modalId, triggerElement) {
    var modal = document.getElementById(modalId);
    if (!modal) return;

    lastFocusedElement = triggerElement || document.activeElement;

    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    // Focus first focusable element inside modal
    var focusable = modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (focusable.length > 0) {
      setTimeout(function () {
        focusable[0].focus();
      }, 50);
    }
  }

  /**
   * Close a modal dialog.
   * @param {HTMLElement|string} modal - Element or ID
   */
  function closeModal(modal) {
    if (typeof modal === 'string') {
      modal = document.getElementById(modal);
    }
    if (!modal) return;

    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');

    // Check if any other modal is still active
    var anyActive = document.querySelector('.modal-overlay.active');
    if (!anyActive) {
      document.body.style.overflow = '';
    }

    // Restore focus to trigger element for keyboard accessibility
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      try {
        lastFocusedElement.focus();
      } catch (e) {
        // Ignore if element is no longer focusable
      }
    }
  }

  /**
   * Close all currently open modals.
   */
  function closeAllModals() {
    document.querySelectorAll('.modal-overlay.active').forEach(function (modal) {
      closeModal(modal);
    });
  }

  // ── Global Event Delegation ───────────────────────────────

  // Dismiss button and backdrop clicks
  document.addEventListener('click', function (e) {
    var dismissBtn = e.target.closest('[data-dismiss="modal"]');
    if (dismissBtn) {
      e.preventDefault();
      var modal = dismissBtn.closest('.modal-overlay');
      closeModal(modal);
      return;
    }

    // Click on overlay background
    if (e.target.classList.contains('modal-overlay')) {
      closeModal(e.target);
    }
  });

  // Escape key listener & Focus Trap
  document.addEventListener('keydown', function (e) {
    var activeModal = document.querySelector('.modal-overlay.active');
    if (!activeModal) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal(activeModal);
      return;
    }

    // Trap focus inside active modal
    if (e.key === 'Tab') {
      var focusable = activeModal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (focusable.length === 0) return;

      var firstElement = focusable[0];
      var lastElement = focusable[focusable.length - 1];

      if (e.shiftKey) {
        // Shift + Tab
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    }
  });

  // Export module
  window.RoadRescue.modal = {
    open: openModal,
    openModal: openModal,
    close: closeModal,
    closeModal: closeModal,
    closeAll: closeAllModals
  };

  // Global convenience aliases
  window.openModal = openModal;
  window.closeModal = closeModal;
})();
