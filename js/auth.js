/* ================================================================
   ROAD RESCUE SYSTEM — Authentication & Form Validation Module
   ================================================================
   Handles client-side validation, accessible password toggles,
   error announcements, and honest frontend demonstration notices
   for the Sign-In and Registration interfaces.

   SECURITY & DEMO NOTICE:
   This module runs strictly in the browser. It does not store
   passwords or personal data in localStorage/cookies, nor does it
   claim real authentication. Secure auth and database persistence
   will be handled by the upcoming Java Spring Boot backend.
   ================================================================ */

(function () {
  'use strict';

  // Initialize global namespace
  window.RoadRescue = window.RoadRescue || {};

  // ── Validation Helpers ────────────────────────────────────────

  /**
   * Validate standard email format (user@domain.tld).
   * @param {string} email
   * @returns {boolean}
   */
  function isValidEmail(email) {
    if (!email) return false;
    var trimmed = email.trim();
    // Standard RFC-compliant email pattern
    var emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
    return emailRegex.test(trimmed);
  }

  /**
   * Validate phone number (supports international + code, dashes, parentheses, min 10 digits).
   * @param {string} phone
   * @returns {boolean}
   */
  function isValidPhone(phone) {
    if (!phone) return false;
    var trimmed = phone.trim();
    // Count digits only
    var digits = trimmed.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      return false;
    }
    // General international or domestic phone format
    var phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,4}[-\s.]?[0-9]{1,9}$/;
    return phoneRegex.test(trimmed);
  }

  /**
   * Display accessible field error and update state.
   * @param {HTMLInputElement} inputElem
   * @param {HTMLElement} errorElem
   * @param {string} message
   */
  function setFieldError(inputElem, errorElem, message) {
    if (inputElem) {
      inputElem.classList.add('error');
      inputElem.classList.remove('success');
      inputElem.setAttribute('aria-invalid', 'true');
    }
    if (errorElem) {
      errorElem.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> <span>' + message + '</span>';
      errorElem.classList.remove('hidden');
    }
  }

  /**
   * Clear error message and reset field invalid state.
   * @param {HTMLInputElement} inputElem
   * @param {HTMLElement} errorElem
   */
  function clearFieldError(inputElem, errorElem) {
    if (inputElem) {
      inputElem.classList.remove('error');
      inputElem.setAttribute('aria-invalid', 'false');
    }
    if (errorElem) {
      errorElem.textContent = '';
      errorElem.classList.add('hidden');
    }
  }

  /**
   * Mark field with success state.
   * @param {HTMLInputElement} inputElem
   * @param {HTMLElement} errorElem
   */
  function setFieldSuccess(inputElem, errorElem) {
    clearFieldError(inputElem, errorElem);
    if (inputElem && inputElem.value.trim().length > 0) {
      inputElem.classList.add('success');
    }
  }

  // ── Password Visibility Toggle ────────────────────────────────

  /**
   * Attach accessible click & keyboard toggle behavior to password show/hide buttons.
   * @param {HTMLButtonElement} toggleBtn
   */
  function initPasswordToggle(toggleBtn) {
    if (!toggleBtn) return;

    var targetId = toggleBtn.getAttribute('data-target');
    var inputElem = document.getElementById(targetId);
    if (!inputElem) return;

    var eyeIcon = toggleBtn.querySelector('.icon-eye');
    var eyeOffIcon = toggleBtn.querySelector('.icon-eye-off');

    toggleBtn.addEventListener('click', function (e) {
      e.preventDefault();
      var isPassword = inputElem.type === 'password';

      if (isPassword) {
        inputElem.type = 'text';
        toggleBtn.setAttribute('aria-label', 'Hide password');
        toggleBtn.setAttribute('aria-pressed', 'true');
        if (eyeIcon) eyeIcon.classList.add('hidden');
        if (eyeOffIcon) eyeOffIcon.classList.remove('hidden');
      } else {
        inputElem.type = 'password';
        toggleBtn.setAttribute('aria-label', 'Show password');
        toggleBtn.setAttribute('aria-pressed', 'false');
        if (eyeIcon) eyeIcon.classList.remove('hidden');
        if (eyeOffIcon) eyeOffIcon.classList.add('hidden');
      }

      // Return focus to input or keep on button
      toggleBtn.focus();
    });
  }



  // ── Sign-In Form Controller ───────────────────────────────────

  function initLoginForm() {
    var form = document.getElementById('auth-login-form');
    if (!form) return;

    var emailInput = document.getElementById('login-email');
    var emailError = document.getElementById('login-email-error');
    var passwordInput = document.getElementById('login-password');
    var passwordError = document.getElementById('login-password-error');
    var rememberCheck = document.getElementById('login-remember');
    var passwordToggle = document.getElementById('login-password-toggle');
    var bannerContainer = document.getElementById('login-banner-container');
    var submitBtn = document.getElementById('login-submit-btn');
    var submitText = document.getElementById('login-submit-text');

    if (passwordToggle) {
      initPasswordToggle(passwordToggle);
    }

    // Live validation on input
    if (emailInput) {
      emailInput.addEventListener('input', function () {
        if (emailInput.classList.contains('error')) {
          if (isValidEmail(emailInput.value)) {
            setFieldSuccess(emailInput, emailError);
          }
        }
      });
      emailInput.addEventListener('blur', function () {
        var val = emailInput.value.trim();
        if (val.length === 0) {
          setFieldError(emailInput, emailError, 'Email address is required.');
        } else if (!isValidEmail(val)) {
          setFieldError(emailInput, emailError, 'Please enter a valid email address (e.g. driver@roadrescue.com).');
        } else {
          setFieldSuccess(emailInput, emailError);
        }
      });
    }

    if (passwordInput) {
      passwordInput.addEventListener('input', function () {
        if (passwordInput.classList.contains('error') && passwordInput.value.trim().length >= 6) {
          setFieldSuccess(passwordInput, passwordError);
        }
      });
      passwordInput.addEventListener('blur', function () {
        var val = passwordInput.value.trim();
        if (val.length === 0) {
          setFieldError(passwordInput, passwordError, 'Password is required.');
        } else if (val.length < 6) {
          setFieldError(passwordInput, passwordError, 'Password must be at least 6 characters.');
        } else {
          setFieldSuccess(passwordInput, passwordError);
        }
      });
    }

    function showBannerError(title, message, htmlExtra) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="form-alert-banner error" role="alert">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
          '<div>' +
            '<strong>' + escapeHtml(title) + '</strong><br>' +
            '<span>' + escapeHtml(message) + '</span>' +
            (htmlExtra ? '<div style="margin-top: 6px;">' + htmlExtra + '</div>' : '') +
          '</div>' +
        '</div>';
    }

    function showBannerSuccess(name, role) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="form-alert-banner success" role="status">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' +
          '<div>' +
            '<strong>Sign In Successful</strong><br>' +
            'Welcome back, <strong>' + escapeHtml(name) + '</strong> (' + escapeHtml(role) + ').<br>' +
            '<span style="font-size: 11px; opacity: 0.9;">Opening driver dashboard...</span>' +
          '</div>' +
        '</div>';
    }

    function setSubmitting(isSubmitting) {
      if (submitBtn) {
        submitBtn.disabled = isSubmitting;
      }
      if (submitText) {
        submitText.textContent = isSubmitting ? 'Signing in...' : 'Sign In';
      }
    }

    // Form submission connected to Supabase Auth
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var hasError = false;
      var firstInvalid = null;

      // Reset any previous banner
      if (bannerContainer) {
        bannerContainer.innerHTML = '';
      }

      // 1. Email check
      var emailVal = emailInput ? emailInput.value.trim() : '';
      if (!emailVal) {
        setFieldError(emailInput, emailError, 'Email address is required.');
        hasError = true;
        if (!firstInvalid) firstInvalid = emailInput;
      } else if (!isValidEmail(emailVal)) {
        setFieldError(emailInput, emailError, 'Please enter a valid email address format.');
        hasError = true;
        if (!firstInvalid) firstInvalid = emailInput;
      } else {
        setFieldSuccess(emailInput, emailError);
      }

      // 2. Password check
      var passwordVal = passwordInput ? passwordInput.value : '';
      if (!passwordVal) {
        setFieldError(passwordInput, passwordError, 'Password is required.');
        hasError = true;
        if (!firstInvalid) firstInvalid = passwordInput;
      } else if (passwordVal.length < 6) {
        setFieldError(passwordInput, passwordError, 'Password must be at least 6 characters.');
        hasError = true;
        if (!firstInvalid) firstInvalid = passwordInput;
      } else {
        setFieldSuccess(passwordInput, passwordError);
      }

      if (hasError) {
        if (firstInvalid) firstInvalid.focus();
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Sign In Failed',
            message: 'Please review the highlighted fields and correct errors.',
            type: 'warning'
          });
        }
        return;
      }

      // Check Supabase Client availability
      var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
      if (!supabase) {
        showBannerError('Supabase Client Unavailable', 'The Supabase client is not initialized. Please verify configuration.');
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Authentication Error',
            message: 'Supabase client is not ready. Check internet connection or configuration.',
            type: 'error'
          });
        }
        return;
      }

      setSubmitting(true);

      try {
        // Authenticate with Supabase Auth
        // SECURITY RULE: Never print or display passwords in logs!
        var authRes = await supabase.auth.signInWithPassword({
          email: emailVal,
          password: passwordVal
        });

        if (authRes.error) {
          // Clear password input immediately for security
          if (passwordInput) {
            passwordInput.value = '';
            passwordInput.classList.remove('success');
          }

          var rawMsg = (authRes.error.message || '').toLowerCase();
          var errCode = authRes.error.code || authRes.error.status || '400';
          var rawErrorText = authRes.error.message || 'Authentication error';
          var friendlyMsg = rawErrorText;
          var htmlExtra = '';

          var isInvalidCreds = rawMsg.indexOf('invalid login credentials') !== -1 || rawMsg.indexOf('invalid credentials') !== -1;

          if (isInvalidCreds) {
            friendlyMsg = 'Invalid email or password. Please verify your credentials and try again.';
            htmlExtra = '<span style="font-size: 10px; opacity: 0.7;">Supabase Error: ' + escapeHtml(rawErrorText) + ' (Code: ' + escapeHtml(String(errCode)) + ')</span>';
          } else if (rawMsg.indexOf('rate limit') !== -1) {
            friendlyMsg = 'Too many failed login attempts. Please wait a few moments before trying again.';
            htmlExtra = '<span style="font-size: 10px; opacity: 0.7;">Supabase Error: ' + escapeHtml(rawErrorText) + ' (Code: ' + escapeHtml(String(errCode)) + ')</span>';
          } else {
            friendlyMsg = rawErrorText;
            htmlExtra = '<span style="font-size: 10px; opacity: 0.7;">Supabase Error: ' + escapeHtml(rawErrorText) + ' (Code: ' + escapeHtml(String(errCode)) + ')</span>';
          }

          // NEVER log password, access token, or refresh token
          console.warn('⚠️ [Road Rescue Auth] Sign in failed for:', emailVal, '- Code:', errCode, '- Reason:', rawErrorText);
          showBannerError('Authentication Failed', friendlyMsg, htmlExtra);

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Sign In Failed',
              message: isInvalidCreds ? 'Invalid email or password.' : friendlyMsg,
              type: 'error',
              duration: 5000
            });
          }
          return;
        }

        var authUser = authRes.data ? authRes.data.user : null;
        if (!authUser || !authUser.id) {
          showBannerError('Authentication Incomplete', 'Session was created but user identity could not be retrieved.');
          return;
        }

        // Retrieve profile from public.profiles using the current authenticated user's ID
        var profileRes = await supabase
          .from('profiles')
          .select('id, full_name, email, phone, role, avatar_url')
          .eq('id', authUser.id)
          .maybeSingle();

        if (profileRes.error) {
          var errCode = profileRes.error.code || '';
          var errMsg = profileRes.error.message || '';
          console.error('❌ [Road Rescue Auth] Profile retrieval error:', errCode, errMsg);

          // Revoke access safely
          await supabase.auth.signOut();
          if (window.RoadRescue.dashboard) {
            window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
          }

          var isPermissionError = errCode === '42501' || errMsg.toLowerCase().indexOf('permission denied') !== -1;

          if (isPermissionError) {
            showBannerError(
              'Database Permission Denied',
              'Authentication succeeded, but the database denied read access to the profiles table (Error 42501: permission denied for table profiles). Please grant SELECT on table public.profiles to the authenticated role.'
            );
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Database Permission Denied',
                message: 'Your account is authenticated, but database permissions prevent loading the profile table.',
                type: 'error',
                duration: 6000
              });
            }
          } else {
            showBannerError(
              'Profile Retrieval Failed',
              'An unexpected database error occurred while loading your profile (' + errMsg + '). Access has been safely denied.'
            );
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Database Error',
                message: 'Failed to retrieve profile record from database.',
                type: 'error',
                duration: 5000
              });
            }
          }
          return;
        }

        var profile = profileRes.data;
        if (!profile) {
          console.warn('⚠️ [Road Rescue Auth] No matching profile record in public.profiles for ID:', authUser.id);
          // Revoke access safely
          await supabase.auth.signOut();
          if (window.RoadRescue.dashboard) {
            window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
          }
          showBannerError(
            'Profile Record Missing',
            'Your account is authenticated, but no profile row exists for your user ID in public.profiles. If you recently registered, please ensure the automatic profile trigger (handle_new_user) ran.'
          );
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Profile Missing',
              message: 'Account has no corresponding profile row in public.profiles.',
              type: 'error',
              duration: 5000
            });
          }
          return;
        }

        // Check if role is valid
        var validRoles = ['driver', 'provider', 'admin'];
        var userRole = (profile.role || '').toLowerCase();
        if (!userRole || validRoles.indexOf(userRole) === -1) {
          console.warn('⚠️ [Road Rescue Auth] Invalid profile role:', profile.role);
          // Revoke access safely
          await supabase.auth.signOut();
          if (window.RoadRescue.dashboard) {
            window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
          }
          showBannerError('Unauthorized Account Role', 'Account has an unrecognized or invalid role ("' + (profile.role || 'none') + '"). Access has been revoked.');
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Invalid Role',
              message: 'Account role is not recognized for system access.',
              type: 'error',
              duration: 5000
            });
          }
          return;
        }

        // Clear password field immediately
        if (passwordInput) {
          passwordInput.value = '';
          passwordInput.classList.remove('success');
        }

        // Build authenticated user object
        var friendlyRole = userRole === 'driver' ? 'Driver Member' :
                           userRole === 'provider' ? 'Service Provider' :
                           userRole === 'admin' ? 'Administrator' : profile.role;

        var currentUser = {
          id: profile.id,
          name: profile.full_name || (profile.email ? profile.email.split('@')[0] : 'Driver Member'),
          email: profile.email || authUser.email,
          phone: profile.phone || '',
          role: userRole,
          roleDisplay: friendlyRole,
          isLoggedIn: true
        };

        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.setUser(currentUser);
        }

        showBannerSuccess(currentUser.name, currentUser.roleDisplay);

        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Welcome Back!',
            message: 'Signed in as ' + currentUser.name + ' (' + currentUser.roleDisplay + ').',
            type: 'success',
            duration: 4000
          });
        }

        // Navigate to role-appropriate workspace
        setTimeout(function () {
          if (window.RoadRescue.navigation && window.location.hash.indexOf('login') !== -1) {
            if (currentUser.role === 'admin') {
              window.RoadRescue.navigation.navigate('#/admin/dashboard');
            } else if (currentUser.role === 'provider') {
              window.RoadRescue.navigation.navigate('#/dispatches');
            } else {
              window.RoadRescue.navigation.navigate('#/dashboard');
            }
          }
        }, 700);

      } catch (submitErr) {
        console.error('❌ [Road Rescue Auth] Unexpected login error:', submitErr);
        showBannerError('Unexpected Error', 'An unexpected error occurred during authentication. Please try again.');
      } finally {
        setSubmitting(false);
      }
    });
  }

  // ── Administrator Sign-In Form Controller ────────────────────

  function initAdminLoginForm() {
    var form = document.getElementById('auth-admin-login-form');
    if (!form) return;

    var emailInput = document.getElementById('admin-login-email');
    var emailError = document.getElementById('admin-login-email-error');
    var passwordInput = document.getElementById('admin-login-password');
    var passwordError = document.getElementById('admin-login-password-error');
    var passwordToggle = document.getElementById('admin-login-password-toggle');
    var bannerContainer = document.getElementById('admin-login-banner-container');
    var submitBtn = document.getElementById('admin-login-submit-btn');
    var submitText = document.getElementById('admin-login-submit-text');

    if (passwordToggle && !passwordToggle.dataset.attached) {
      passwordToggle.dataset.attached = 'true';
      initPasswordToggle(passwordToggle);
    }

    function showAdminBannerError(title, message, extraHtml) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="auth-notice-card" style="border-left-color: var(--color-danger-500); background: rgba(239, 68, 68, 0.08); margin-bottom: var(--space-4);" role="alert">' +
          '<div style="display: flex; gap: var(--space-2); align-items: flex-start;">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-danger-400)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0; margin-top: 2px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
            '<div>' +
              '<strong style="color: var(--color-danger-400); font-size: var(--text-xs); display: block; margin-bottom: 2px;">' + escapeHtml(title) + '</strong>' +
              '<p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin: 0; line-height: 1.4;">' + escapeHtml(message) + '</p>' +
              (extraHtml ? ('<div style="margin-top: 4px;">' + extraHtml + '</div>') : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }

    function showAdminBannerSuccess(name) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="auth-notice-card" style="border-left-color: var(--color-success-500); background: rgba(34, 197, 94, 0.08); margin-bottom: var(--space-4);" role="status">' +
          '<div style="display: flex; gap: var(--space-2); align-items: center;">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success-400)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' +
            '<p style="font-size: var(--text-xs); color: var(--color-text-primary); margin: 0;">' +
              'Authenticated as Administrator <strong>' + escapeHtml(name) + '</strong>. Redirecting to admin console...' +
            '</p>' +
          '</div>' +
        '</div>';
    }

    function clearAdminBanner() {
      if (bannerContainer) bannerContainer.innerHTML = '';
    }

    function setAdminSubmitting(isSubmitting) {
      if (submitBtn) submitBtn.disabled = isSubmitting;
      if (submitText) {
        submitText.textContent = isSubmitting ? 'Authenticating Admin...' : 'Sign In to Admin Console';
      }
    }

    // Attach submit listener once
    if (!form.dataset.attached) {
      form.dataset.attached = 'true';
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        clearAdminBanner();

        var emailVal = emailInput ? emailInput.value.trim() : '';
        var passwordVal = passwordInput ? passwordInput.value : '';
        var hasError = false;

        if (!emailVal) {
          setFieldError(emailInput, emailError, 'Administrator email is required.');
          hasError = true;
        } else if (!isValidEmail(emailVal)) {
          setFieldError(emailInput, emailError, 'Please enter a valid email address.');
          hasError = true;
        } else {
          setFieldSuccess(emailInput, emailError);
        }

        if (!passwordVal) {
          setFieldError(passwordInput, passwordError, 'Password is required.');
          hasError = true;
        } else if (passwordVal.length < 6) {
          setFieldError(passwordInput, passwordError, 'Password must be at least 6 characters.');
          hasError = true;
        } else {
          setFieldSuccess(passwordInput, passwordError);
        }

        if (hasError) return;

        var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
        if (!supabase) {
          showAdminBannerError('Supabase Unavailable', 'Supabase client is not ready. Please refresh the page.');
          return;
        }

        setAdminSubmitting(true);

        try {
          var authRes = await supabase.auth.signInWithPassword({
            email: emailVal,
            password: passwordVal
          });

          if (authRes.error) {
            if (passwordInput) passwordInput.value = '';
            var rawError = authRes.error.message || 'Authentication error';
            var isInvalid = rawError.toLowerCase().indexOf('invalid login credentials') !== -1;
            var friendlyMsg = isInvalid ? 'Invalid email or password.' : rawError;
            showAdminBannerError('Authentication Failed', friendlyMsg);
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Admin Sign In Failed',
                message: friendlyMsg,
                type: 'error',
                duration: 5000
              });
            }
            return;
          }

          var authUser = authRes.data ? authRes.data.user : null;
          if (!authUser || !authUser.id) {
            showAdminBannerError('Authentication Error', 'Session created but user identity could not be retrieved.');
            return;
          }

          // Strict Authorization Check: Verify admin role using trusted server-side profile and RPC
          var profileRes = await supabase
            .from('profiles')
            .select('id, full_name, email, phone, role')
            .eq('id', authUser.id)
            .maybeSingle();

          var userRole = (profileRes.data && profileRes.data.role ? profileRes.data.role : '').toLowerCase();

          // Also execute server-side is_admin() RPC check
          var rpcIsAdmin = false;
          try {
            var rpcCheck = await supabase.rpc('is_admin');
            if (rpcCheck && !rpcCheck.error && rpcCheck.data === true) {
              rpcIsAdmin = true;
            }
          } catch (rpcErr) {
            console.warn('⚠️ [Road Rescue Admin] is_admin RPC check warning:', rpcErr);
          }

          var isVerifiedAdmin = (userRole === 'admin') || rpcIsAdmin;

          if (!isVerifiedAdmin) {
            // Revoke access immediately — user is NOT an administrator!
            await supabase.auth.signOut();
            if (window.RoadRescue.dashboard) {
              window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
            }
            if (passwordInput) passwordInput.value = '';

            var deniedMsg = 'Access Denied: The account "' + escapeHtml(authUser.email) + '" is registered as a ' + (userRole || 'standard user') + ', not an administrator. Admin access is restricted to verified administrators.';
            showAdminBannerError('Administrator Privileges Required', deniedMsg);

            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Access Denied',
                message: 'This account does not have administrator privileges.',
                type: 'error',
                duration: 6000
              });
            }
            return;
          }

          // Verified Admin!
          var adminUser = {
            id: authUser.id,
            name: (profileRes.data && profileRes.data.full_name) || authUser.email.split('@')[0],
            email: authUser.email,
            role: 'admin',
            roleDisplay: 'Administrator',
            isLoggedIn: true
          };

          if (window.RoadRescue.dashboard) {
            window.RoadRescue.dashboard.setUser(adminUser);
          }

          showAdminBannerSuccess(adminUser.name);

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Administrator Verified',
              message: 'Welcome back, ' + adminUser.name + ' (Administrator).',
              type: 'success',
              duration: 3500
            });
          }

          // Navigate directly to admin dashboard
          setTimeout(function () {
            if (window.RoadRescue.navigation) {
              window.RoadRescue.navigation.navigate('#/admin/dashboard');
            } else {
              window.location.hash = '#/admin/dashboard';
            }
          }, 800);

        } catch (err) {
          console.error('❌ [Road Rescue Admin] Login exception:', err);
          showAdminBannerError('Login Error', err.message || 'An unexpected error occurred.');
        } finally {
          setAdminSubmitting(false);
        }
      });
    }
  }

  // ── Registration Form Controller ──────────────────────────────

  function initRegisterForm() {
    var form = document.getElementById('auth-register-form');
    if (!form) return;

    var nameInput = document.getElementById('register-name');
    var nameError = document.getElementById('register-name-error');
    var emailInput = document.getElementById('register-email');
    var emailError = document.getElementById('register-email-error');
    var phoneInput = document.getElementById('register-phone');
    var phoneError = document.getElementById('register-phone-error');
    var passwordInput = document.getElementById('register-password');
    var passwordError = document.getElementById('register-password-error');
    var confirmPasswordInput = document.getElementById('register-confirm-password');
    var confirmPasswordError = document.getElementById('register-confirm-password-error');
    var termsCheck = document.getElementById('register-terms');
    var termsError = document.getElementById('register-terms-error');
    var bannerContainer = document.getElementById('register-banner-container');
    var submitBtn = document.getElementById('register-submit-btn');
    var submitText = document.getElementById('register-submit-text');

    // Password show/hide buttons
    var passwordToggle = document.getElementById('register-password-toggle');
    var confirmPasswordToggle = document.getElementById('register-confirm-password-toggle');
    if (passwordToggle) initPasswordToggle(passwordToggle);
    if (confirmPasswordToggle) initPasswordToggle(confirmPasswordToggle);

    // Live validation listeners
    if (nameInput) {
      nameInput.addEventListener('input', function () {
        if (nameInput.classList.contains('error') && nameInput.value.trim().length >= 2) {
          setFieldSuccess(nameInput, nameError);
        }
      });
      nameInput.addEventListener('blur', function () {
        var val = nameInput.value.trim();
        if (val.length === 0) {
          setFieldError(nameInput, nameError, 'Full name is required.');
        } else if (val.length < 2) {
          setFieldError(nameInput, nameError, 'Full name must contain at least 2 characters.');
        } else {
          setFieldSuccess(nameInput, nameError);
        }
      });
    }

    if (emailInput) {
      emailInput.addEventListener('input', function () {
        if (emailInput.classList.contains('error') && isValidEmail(emailInput.value)) {
          setFieldSuccess(emailInput, emailError);
        }
      });
      emailInput.addEventListener('blur', function () {
        var val = emailInput.value.trim();
        if (val.length === 0) {
          setFieldError(emailInput, emailError, 'Email address is required.');
        } else if (!isValidEmail(val)) {
          setFieldError(emailInput, emailError, 'Please enter a valid email address.');
        } else {
          setFieldSuccess(emailInput, emailError);
        }
      });
    }

    if (phoneInput) {
      phoneInput.addEventListener('input', function () {
        if (phoneInput.classList.contains('error') && isValidPhone(phoneInput.value)) {
          setFieldSuccess(phoneInput, phoneError);
        }
      });
      phoneInput.addEventListener('blur', function () {
        var val = phoneInput.value.trim();
        if (val.length === 0) {
          setFieldError(phoneInput, phoneError, 'Phone number is required for rescue dispatch.');
        } else if (!isValidPhone(val)) {
          setFieldError(phoneInput, phoneError, 'Please enter a valid phone number (at least 10 digits).');
        } else {
          setFieldSuccess(phoneInput, phoneError);
        }
      });
    }

    if (passwordInput) {
      passwordInput.addEventListener('input', function () {
        if (passwordInput.classList.contains('error') && passwordInput.value.length >= 8) {
          setFieldSuccess(passwordInput, passwordError);
        }
        if (confirmPasswordInput && confirmPasswordInput.value.length > 0) {
          if (confirmPasswordInput.value !== passwordInput.value) {
            setFieldError(confirmPasswordInput, confirmPasswordError, 'Passwords do not match.');
          } else {
            setFieldSuccess(confirmPasswordInput, confirmPasswordError);
          }
        }
      });
      passwordInput.addEventListener('blur', function () {
        var val = passwordInput.value;
        if (val.length === 0) {
          setFieldError(passwordInput, passwordError, 'Password is required.');
        } else if (val.length < 8) {
          setFieldError(passwordInput, passwordError, 'Password must be at least 8 characters long.');
        } else {
          setFieldSuccess(passwordInput, passwordError);
        }
      });
    }

    if (confirmPasswordInput) {
      confirmPasswordInput.addEventListener('input', function () {
        if (confirmPasswordInput.value === passwordInput.value) {
          setFieldSuccess(confirmPasswordInput, confirmPasswordError);
        }
      });
      confirmPasswordInput.addEventListener('blur', function () {
        var val = confirmPasswordInput.value;
        if (val.length === 0) {
          setFieldError(confirmPasswordInput, confirmPasswordError, 'Please confirm your password.');
        } else if (val !== passwordInput.value) {
          setFieldError(confirmPasswordInput, confirmPasswordError, 'Passwords do not match.');
        } else {
          setFieldSuccess(confirmPasswordInput, confirmPasswordError);
        }
      });
    }

    if (termsCheck) {
      termsCheck.addEventListener('change', function () {
        if (termsCheck.checked) {
          clearFieldError(termsCheck, termsError);
        }
      });
    }

    function showRegisterBannerError(title, message) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="form-alert-banner error" role="alert">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
          '<div>' +
            '<strong>' + escapeHtml(title) + '</strong><br>' +
            escapeHtml(message) +
          '</div>' +
        '</div>';
    }

    function setRegisterSubmitting(isSubmitting) {
      if (submitBtn) submitBtn.disabled = isSubmitting;
      if (submitText) submitText.textContent = isSubmitting ? 'Creating Account...' : 'Create Account';
    }

    // Form submission connected to Supabase Auth signUp
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var hasError = false;
      var firstInvalid = null;

      if (bannerContainer) {
        bannerContainer.innerHTML = '';
      }

      // 1. Full Name
      var nameVal = nameInput ? nameInput.value.trim() : '';
      if (!nameVal) {
        setFieldError(nameInput, nameError, 'Full name is required.');
        hasError = true;
        if (!firstInvalid) firstInvalid = nameInput;
      } else if (nameVal.length < 2) {
        setFieldError(nameInput, nameError, 'Full name must contain at least 2 characters.');
        hasError = true;
        if (!firstInvalid) firstInvalid = nameInput;
      } else {
        setFieldSuccess(nameInput, nameError);
      }

      // 2. Email
      var emailVal = emailInput ? emailInput.value.trim() : '';
      if (!emailVal) {
        setFieldError(emailInput, emailError, 'Email address is required.');
        hasError = true;
        if (!firstInvalid) firstInvalid = emailInput;
      } else if (!isValidEmail(emailVal)) {
        setFieldError(emailInput, emailError, 'Please enter a valid email address.');
        hasError = true;
        if (!firstInvalid) firstInvalid = emailInput;
      } else {
        setFieldSuccess(emailInput, emailError);
      }

      // 3. Phone
      var phoneVal = phoneInput ? phoneInput.value.trim() : '';
      if (!phoneVal) {
        setFieldError(phoneInput, phoneError, 'Phone number is required for dispatch.');
        hasError = true;
        if (!firstInvalid) firstInvalid = phoneInput;
      } else if (!isValidPhone(phoneVal)) {
        setFieldError(phoneInput, phoneError, 'Please enter a valid phone number (at least 10 digits).');
        hasError = true;
        if (!firstInvalid) firstInvalid = phoneInput;
      } else {
        setFieldSuccess(phoneInput, phoneError);
      }

      // 4. Password
      var passVal = passwordInput ? passwordInput.value : '';
      if (!passVal) {
        setFieldError(passwordInput, passwordError, 'Password is required.');
        hasError = true;
        if (!firstInvalid) firstInvalid = passwordInput;
      } else if (passVal.length < 8) {
        setFieldError(passwordInput, passwordError, 'Password must be at least 8 characters long.');
        hasError = true;
        if (!firstInvalid) firstInvalid = passwordInput;
      } else {
        setFieldSuccess(passwordInput, passwordError);
      }

      // 5. Confirm Password
      var confirmPassVal = confirmPasswordInput ? confirmPasswordInput.value : '';
      if (!confirmPassVal) {
        setFieldError(confirmPasswordInput, confirmPasswordError, 'Please confirm your password.');
        hasError = true;
        if (!firstInvalid) firstInvalid = confirmPasswordInput;
      } else if (confirmPassVal !== passVal) {
        setFieldError(confirmPasswordInput, confirmPasswordError, 'Passwords do not match.');
        hasError = true;
        if (!firstInvalid) firstInvalid = confirmPasswordInput;
      } else {
        setFieldSuccess(confirmPasswordInput, confirmPasswordError);
      }

      // 6. Terms
      if (termsCheck && !termsCheck.checked) {
        setFieldError(termsCheck, termsError, 'You must accept the Terms and Conditions to register.');
        hasError = true;
        if (!firstInvalid) firstInvalid = termsCheck;
      } else if (termsCheck) {
        clearFieldError(termsCheck, termsError);
      }

      if (hasError) {
        if (firstInvalid) firstInvalid.focus();
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Registration Incomplete',
            message: 'Please resolve the highlighted validation errors.',
            type: 'warning'
          });
        }
        return;
      }

      // Supabase Client Check
      var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
      if (!supabase) {
        showRegisterBannerError('Supabase Offline', 'Supabase client is not initialized. Please verify configuration.');
        return;
      }

      setRegisterSubmitting(true);

      try {
        // SECURITY REQUIREMENTS:
        // - Pass metadata (full_name, phone) via options.data so the handle_new_user() trigger creates the profile.
        // - Never insert plaintext passwords into any database table.
        // - Never allow the user to select or submit an admin role.
        var signUpRes = await supabase.auth.signUp({
          email: emailVal,
          password: passVal,
          options: {
            data: {
              full_name: nameVal,
              phone: phoneVal
            }
          }
        });

        // Clear password fields immediately for security
        if (passwordInput) {
          passwordInput.value = '';
          passwordInput.classList.remove('success');
        }
        if (confirmPasswordInput) {
          confirmPasswordInput.value = '';
          confirmPasswordInput.classList.remove('success');
        }

        if (signUpRes.error) {
          var rawMsg = (signUpRes.error.message || '').toLowerCase();
          var friendlyMsg = signUpRes.error.message;

          if (rawMsg.indexOf('already registered') !== -1 || rawMsg.indexOf('user already exists') !== -1 || rawMsg.indexOf('duplicate') !== -1) {
            friendlyMsg = 'An account with this email address is already registered. Please sign in instead.';
          } else if (rawMsg.indexOf('rate limit') !== -1) {
            friendlyMsg = 'Too many registration requests. Please wait a moment before trying again.';
          }

          console.warn('⚠️ [Road Rescue Auth] Registration failed for:', emailVal, '- Reason:', signUpRes.error.message);
          showRegisterBannerError('Registration Failed', friendlyMsg);

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Registration Failed',
              message: friendlyMsg,
              type: 'error',
              duration: 6000
            });
          }
          return;
        }

        var authUser = signUpRes.data ? signUpRes.data.user : null;
        var authSession = signUpRes.data ? signUpRes.data.session : null;

        // Check if Supabase returned an existing user with empty identities (duplicate email protection when email confirm is enabled)
        if (authUser && Array.isArray(authUser.identities) && authUser.identities.length === 0) {
          var dupeMsg = 'An account with this email address is already registered. Please sign in or reset your password.';
          showRegisterBannerError('Account Exists', dupeMsg);
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Account Already Exists',
              message: dupeMsg,
              type: 'warning',
              duration: 6000
            });
          }
          return;
        }

        // Handle registration completion
        if (!authSession) {
          // Account registered successfully in Supabase; user can sign in immediately with credentials
          console.log('✅ [Road Rescue Auth] Account registered successfully (sign in immediately):', emailVal);
          if (bannerContainer) {
            bannerContainer.innerHTML =
              '<div class="form-alert-banner success" role="status">' +
                '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' +
                '<div>' +
                  '<strong>Account Created Successfully!</strong><br>' +
                  'Welcome, <strong>' + escapeHtml(nameVal) + '</strong>! Your driver account has been created.<br>' +
                  '<p style="margin: 6px 0 10px 0; font-size: 12px; line-height: 1.4; color: var(--color-text-secondary);">' +
                    'You can now sign in immediately using your email and password.' +
                  '</p>' +
                  '<div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">' +
                    '<a href="#/login" class="btn btn-primary btn-sm">Sign In Now &rarr;</a>' +
                  '</div>' +
                '</div>' +
              '</div>';
          }

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Account Created Successfully!',
              message: 'Your registration is complete. You can sign in immediately with your email and password.',
              type: 'success',
              duration: 5000
            });
          }

          // Automatically pre-fill the email in the login form and navigate to #/login
          setTimeout(function () {
            if (window.RoadRescue.navigation && window.location.hash.indexOf('register') !== -1) {
              var loginEmailInput = document.getElementById('login-email');
              if (loginEmailInput) {
                loginEmailInput.value = emailVal;
              }
              window.RoadRescue.navigation.navigate('#/login');
            }
          }, 1500);
          return;
        }

        // Active session returned; user is authenticated immediately
        console.log('✅ [Road Rescue Auth] Registration authenticated with active session:', emailVal);
        if (authUser) {
          await verifyAndSyncProfile(authUser);
        }

        if (bannerContainer) {
          bannerContainer.innerHTML =
            '<div class="form-alert-banner success" role="status">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' +
              '<div>' +
                '<strong>Account Created Successfully!</strong><br>' +
                'Welcome, <strong>' + escapeHtml(nameVal) + '</strong>! Your driver profile has been created.<br>' +
                '<span style="font-size: 11px; opacity: 0.9;">Redirecting to your dashboard...</span>' +
              '</div>' +
            '</div>';
        }

        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Welcome to Road Rescue!',
            message: 'Your driver account has been created successfully.',
            type: 'success',
            duration: 4000
          });
        }

        setTimeout(function () {
          if (window.RoadRescue.navigation && window.location.hash.indexOf('register') !== -1) {
            window.RoadRescue.navigation.navigate('#/dashboard');
          }
        }, 800);

      } catch (regErr) {
        console.error('❌ [Road Rescue Auth] Unexpected registration error:', regErr);
        showRegisterBannerError('Unexpected Error', 'An unexpected error occurred during registration. Please try again.');
      } finally {
        setRegisterSubmitting(false);
      }
    });
  }

  /**
   * Helper to escape HTML characters in dynamic strings.
   * @param {string} str
   * @returns {string}
   */
  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ── Session Sync & Auth State Management ──────────────────────

  var authListenerRegistered = false;

  /**
   * Retrieves profile from public.profiles for an authenticated user ID.
   * If profile is missing or role is invalid, signs out immediately and returns null.
   * @param {Object} authUser - Supabase Auth User object
   * @returns {Promise<Object|null>} Verified user object or null
   */
  async function verifyAndSyncProfile(authUser) {
    if (!authUser || !authUser.id) return null;

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) return null;

    try {
      var profileRes = await supabase
        .from('profiles')
        .select('id, full_name, email, phone, role, avatar_url')
        .eq('id', authUser.id)
        .maybeSingle();

      if (profileRes.error) {
        var errCode = profileRes.error.code || '';
        var errMsg = profileRes.error.message || '';
        var isPermissionError = errCode === '42501' || errMsg.toLowerCase().indexOf('permission denied') !== -1;

        if (isPermissionError) {
          console.error('❌ [Road Rescue Auth] Database Permission Denied on public.profiles (Error 42501): The authenticated role lacks SELECT privilege.');
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Database Permission Error',
              message: 'Cannot load user profile: Database permission denied on table profiles.',
              type: 'error',
              duration: 6000
            });
          }
        } else {
          console.error('❌ [Road Rescue Auth] Error fetching profile during session sync:', errMsg);
        }

        await supabase.auth.signOut();
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
        }
        return null;
      }

      var profile = profileRes.data;
      if (!profile) {
        console.warn('⚠️ [Road Rescue Auth] Profile missing during session sync for user:', authUser.id);
        if (window.RoadRescue.toast) {
          window.RoadRescue.toast.show({
            title: 'Profile Record Missing',
            message: 'Your account is authenticated, but no profile record exists in public.profiles.',
            type: 'warning',
            duration: 6000
          });
        }
        await supabase.auth.signOut();
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
        }
        return null;
      }

      var validRoles = ['driver', 'provider', 'admin'];
      var userRole = (profile.role || '').toLowerCase();
      if (!userRole || validRoles.indexOf(userRole) === -1) {
        console.warn('⚠️ [Road Rescue Auth] Profile has invalid role ("' + profile.role + '") during sync. Signing out.');
        await supabase.auth.signOut();
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
        }
        return null;
      }

      var friendlyRole = userRole === 'driver' ? 'Driver Member' :
                         userRole === 'provider' ? 'Service Provider' :
                         userRole === 'admin' ? 'Administrator' : profile.role;

      var currentUser = {
        id: profile.id,
        name: profile.full_name || (profile.email ? profile.email.split('@')[0] : 'Driver Member'),
        email: profile.email || authUser.email,
        phone: profile.phone || '',
        role: userRole,
        roleDisplay: friendlyRole,
        isLoggedIn: true
      };

      if (window.RoadRescue.dashboard) {
        window.RoadRescue.dashboard.setUser(currentUser);
      }
      return currentUser;
    } catch (err) {
      console.error('❌ [Road Rescue Auth] Exception in verifyAndSyncProfile:', err);
      return null;
    }
  }

  /**
   * Initializes Supabase onAuthStateChange listener without creating duplicates.
   */
  function setupAuthListener() {
    if (authListenerRegistered) return;

    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) return;

    authListenerRegistered = true;

    supabase.auth.onAuthStateChange(async function (event, session) {
      console.log('🔄 [Road Rescue Auth] onAuthStateChange event:', event);

      if (event === 'SIGNED_OUT' || !session) {
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.setUser({
            id: null,
            name: '',
            email: '',
            role: '',
            roleDisplay: '',
            isLoggedIn: false
          });
        }
        var curHash = window.location.hash || '';
        if (curHash.indexOf('dashboard') !== -1 || curHash.indexOf('request') !== -1 || curHash.indexOf('admin') !== -1) {
          if (window.RoadRescue.navigation) {
            window.RoadRescue.navigation.navigate('#/portal-select');
          }
        }
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (session.user) {
          await verifyAndSyncProfile(session.user);
        }
      }
    });
  }

  /**
   * Restores existing Supabase session on page load.
   */
  async function restoreSession() {
    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    if (!supabase) return;

    try {
      var sessionRes = await supabase.auth.getSession();
      if (sessionRes.error) {
        console.warn('⚠️ [Road Rescue Auth] Error restoring session:', sessionRes.error.message);
        return;
      }

      if (sessionRes.data && sessionRes.data.session && sessionRes.data.session.user) {
        console.log('⚡ [Road Rescue Auth] Restoring session for user:', sessionRes.data.session.user.id);
        var verified = await verifyAndSyncProfile(sessionRes.data.session.user);
        if (verified) {
          console.log('✅ [Road Rescue Auth] Session restored successfully for:', verified.email, '(' + verified.role + ')');
        }
      } else {
        if (window.RoadRescue.dashboard) {
          window.RoadRescue.dashboard.setUser({
            id: null,
            name: '',
            email: '',
            role: '',
            roleDisplay: '',
            isLoggedIn: false
          });
        }
      }
    } catch (err) {
      console.error('❌ [Road Rescue Auth] Session restore exception:', err);
    }
  }

  /**
   * Sign out current user using Supabase signOut and return to portal selection.
   */
  async function signOut() {
    var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
    try {
      if (supabase) {
        await supabase.auth.signOut();
      }
    } catch (e) {
      console.warn('⚠️ [Road Rescue Auth] Error during Supabase signOut:', e);
    }

    if (window.RoadRescue.dashboard) {
      window.RoadRescue.dashboard.setUser({
        id: null,
        name: '',
        email: '',
        role: '',
        roleDisplay: '',
        isLoggedIn: false
      });
      if (typeof window.RoadRescue.dashboard.clearVehicleState === 'function') {
        window.RoadRescue.dashboard.clearVehicleState();
      }
      if (typeof window.RoadRescue.dashboard.clearRequestState === 'function') {
        window.RoadRescue.dashboard.clearRequestState();
      }
    }

    if (window.RoadRescue.toast) {
      window.RoadRescue.toast.show({
        title: 'Signed Out',
        message: 'You have been safely signed out. Returned to portal selection.',
        type: 'info',
        duration: 4000
      });
    }

    if (window.RoadRescue.navigation) {
      if (typeof window.RoadRescue.navigation.updatePortalHeader === 'function') {
        window.RoadRescue.navigation.updatePortalHeader('select');
      }
      window.RoadRescue.navigation.navigate('#/portal-select');
    }
  }

  // ── Provider Portal Sign-In Controller ────────────────────────
  function initProviderLoginForm() {
    var form = document.getElementById('auth-provider-login-form');
    if (!form) return;

    var emailInput = document.getElementById('provider-login-email');
    var emailError = document.getElementById('provider-login-email-error');
    var passwordInput = document.getElementById('provider-login-password');
    var passwordError = document.getElementById('provider-login-password-error');
    var passwordToggle = document.getElementById('provider-login-password-toggle');
    var bannerContainer = document.getElementById('provider-login-banner-container');
    var submitBtn = document.getElementById('provider-login-submit-btn');
    var submitText = document.getElementById('provider-login-submit-text');

    if (passwordToggle && !passwordToggle.dataset.attached) {
      passwordToggle.dataset.attached = 'true';
      initPasswordToggle(passwordToggle);
    }

    // Input validation listeners
    if (emailInput && !emailInput.dataset.attached) {
      emailInput.dataset.attached = 'true';
      emailInput.addEventListener('input', function () {
        if (emailInput.classList.contains('error') && isValidEmail(emailInput.value)) {
          setFieldSuccess(emailInput, emailError);
        }
      });
      emailInput.addEventListener('blur', function () {
        var val = emailInput.value.trim();
        if (val.length === 0) {
          setFieldError(emailInput, emailError, 'Provider account email is required.');
        } else if (!isValidEmail(val)) {
          setFieldError(emailInput, emailError, 'Please enter a valid email address.');
        } else {
          setFieldSuccess(emailInput, emailError);
        }
      });
    }

    if (passwordInput && !passwordInput.dataset.attached) {
      passwordInput.dataset.attached = 'true';
      passwordInput.addEventListener('input', function () {
        if (passwordInput.classList.contains('error') && passwordInput.value.length >= 6) {
          setFieldSuccess(passwordInput, passwordError);
        }
      });
      passwordInput.addEventListener('blur', function () {
        var val = passwordInput.value;
        if (val.length === 0) {
          setFieldError(passwordInput, passwordError, 'Password is required.');
        } else if (val.length < 6) {
          setFieldError(passwordInput, passwordError, 'Password must be at least 6 characters.');
        } else {
          setFieldSuccess(passwordInput, passwordError);
        }
      });
    }

    function showProviderBannerError(title, message, extraHtml) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="auth-notice-card" style="border-left-color: var(--color-danger-500); background: rgba(239, 68, 68, 0.08); margin-bottom: var(--space-4);" role="alert">' +
          '<div style="display: flex; gap: var(--space-2); align-items: flex-start;">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-danger-400)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0; margin-top: 2px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
            '<div>' +
              '<strong style="color: var(--color-danger-400); font-size: var(--text-xs); display: block; margin-bottom: 2px;">' + escapeHtml(title) + '</strong>' +
              '<p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin: 0; line-height: 1.4;">' + escapeHtml(message) + '</p>' +
              (extraHtml ? ('<div style="margin-top: 6px;">' + extraHtml + '</div>') : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }

    function showProviderBannerWarning(title, message, extraHtml) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="auth-notice-card" style="border-left-color: #f59e0b; background: rgba(245, 158, 11, 0.08); margin-bottom: var(--space-4);" role="status">' +
          '<div style="display: flex; gap: var(--space-2); align-items: flex-start;">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0; margin-top: 2px;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>' +
            '<div>' +
              '<strong style="color: #fbbf24; font-size: var(--text-xs); display: block; margin-bottom: 2px;">' + escapeHtml(title) + '</strong>' +
              '<p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin: 0; line-height: 1.4;">' + escapeHtml(message) + '</p>' +
              (extraHtml ? ('<div style="margin-top: 6px;">' + extraHtml + '</div>') : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }

    function showProviderBannerSuccess(title, message, allowTrustedHtml) {
      if (!bannerContainer) return;
      var renderedMessage = allowTrustedHtml === true ? String(message || '') : escapeHtml(message);
      bannerContainer.innerHTML =
        '<div class="auth-notice-card" style="border-left-color: var(--color-success-500); background: rgba(34, 197, 94, 0.08); margin-bottom: var(--space-4);" role="status">' +
          '<div style="display: flex; gap: var(--space-2); align-items: center;">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success-400)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink: 0;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>' +
            '<div>' +
              '<strong style="color: var(--color-success-400); font-size: var(--text-xs); display: block; margin-bottom: 2px;">' + escapeHtml(title) + '</strong>' +
              '<p style="font-size: var(--text-xs); color: var(--color-text-primary); margin: 0; line-height: 1.4;">' + renderedMessage + '</p>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    function clearProviderBanner() {
      if (bannerContainer) bannerContainer.innerHTML = '';
    }

    function setProviderSubmitting(isSubmitting) {
      if (submitBtn) submitBtn.disabled = isSubmitting;
      if (submitText) {
        submitText.textContent = isSubmitting ? 'Authenticating Provider...' : 'Sign In to Provider Workspace';
      }
    }

    if (!form.dataset.attached) {
      form.dataset.attached = 'true';
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        clearProviderBanner();

        var emailVal = emailInput ? emailInput.value.trim() : '';
        var passwordVal = passwordInput ? passwordInput.value : '';
        var hasError = false;

        if (!emailVal) {
          setFieldError(emailInput, emailError, 'Provider account email is required.');
          hasError = true;
        } else if (!isValidEmail(emailVal)) {
          setFieldError(emailInput, emailError, 'Please enter a valid email address format.');
          hasError = true;
        } else {
          setFieldSuccess(emailInput, emailError);
        }

        if (!passwordVal) {
          setFieldError(passwordInput, passwordError, 'Password is required.');
          hasError = true;
        } else if (passwordVal.length < 6) {
          setFieldError(passwordInput, passwordError, 'Password must be at least 6 characters.');
          hasError = true;
        } else {
          setFieldSuccess(passwordInput, passwordError);
        }

        if (hasError) return;

        var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
        if (!supabase) {
          showProviderBannerError('Supabase Offline', 'Database connection client is not available. Please refresh the page.');
          return;
        }

        setProviderSubmitting(true);

        try {
          var authRes = await supabase.auth.signInWithPassword({
            email: emailVal,
            password: passwordVal
          });

          if (authRes.error) {
            if (passwordInput) passwordInput.value = '';
            var rawError = authRes.error.message || 'Authentication error';
            var isInvalid = rawError.toLowerCase().indexOf('invalid login credentials') !== -1;
            var friendlyMsg = isInvalid ? 'Invalid email or password. Please verify your provider credentials.' : rawError;
            showProviderBannerError('Sign In Failed', friendlyMsg);
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Sign In Failed',
                message: friendlyMsg,
                type: 'error',
                duration: 5000
              });
            }
            return;
          }

          var authUser = authRes.data ? authRes.data.user : null;
          if (!authUser || !authUser.id) {
            showProviderBannerError('Authentication Error', 'Session created but user identity could not be retrieved.');
            return;
          }

          // Check user role in public.profiles
          var profileRes = await supabase
            .from('profiles')
            .select('id, full_name, email, phone, role')
            .eq('id', authUser.id)
            .maybeSingle();

          var userRole = (profileRes.data && profileRes.data.role ? profileRes.data.role : '').toLowerCase();

          // Check if registered in public.service_providers
          var providerRes = await supabase
            .from('service_providers')
            .select('id, business_name, is_available, status, user_id')
            .eq('user_id', authUser.id)
            .maybeSingle();

          var isApprovedProvider = (userRole === 'provider') || (providerRes.data && providerRes.data.id);

          // CASE 1: Administrator attempting to sign in through provider portal
          if (userRole === 'admin') {
            await supabase.auth.signOut();
            if (window.RoadRescue.dashboard) {
              window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
            }
            if (passwordInput) passwordInput.value = '';

            var adminMsg = 'Access Denied: The account "' + escapeHtml(authUser.email) + '" is registered as an Administrator, not a service provider. Administrators must sign in through the Admin Portal.';
            showProviderBannerError(
              'Administrator Account Detected',
              adminMsg,
              '<a href="#/admin/login" class="btn btn-outline btn-sm">Go to Admin Sign In &rarr;</a>'
            );
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Admin Account Detected',
                message: 'Administrator accounts must sign in via the Admin Portal.',
                type: 'warning',
                duration: 6000
              });
            }
            return;
          }

          // CASE 2: Approved Service Provider
          if (isApprovedProvider) {
            if (passwordInput) passwordInput.value = '';
            var businessName = (providerRes.data && providerRes.data.business_name) || (profileRes.data && profileRes.data.full_name) || authUser.email.split('@')[0];
            var providerUser = {
              id: authUser.id,
              name: businessName,
              email: authUser.email,
              phone: (profileRes.data && profileRes.data.phone) || '',
              role: 'provider',
              roleDisplay: 'Service Provider',
              providerId: providerRes.data ? providerRes.data.id : null,
              isLoggedIn: true
            };

            if (window.RoadRescue.dashboard) {
              window.RoadRescue.dashboard.setUser(providerUser);
            }

            showProviderBannerSuccess(
              'Provider Verified',
              'Welcome back, <strong>' + escapeHtml(businessName) + '</strong>. Opening provider dispatches console...',
              true
            );

            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Provider Verified',
                message: 'Signed in as ' + businessName + ' (Service Provider).',
                type: 'success',
                duration: 3500
              });
            }

            setTimeout(function () {
              if (window.RoadRescue.navigation) {
                window.RoadRescue.navigation.navigate('#/dispatches');
              } else {
                window.location.hash = '#/dispatches';
              }
            }, 700);
            return;
          }

          // CASE 3: Check if user has an application in public.provider_applications
          var appRes = await supabase
            .from('provider_applications')
            .select('id, business_name, status, rejection_reason, created_at')
            .eq('applicant_id', authUser.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (appRes.data) {
            var app = appRes.data;
            var appStatus = app.status;
            await supabase.auth.signOut();
            if (window.RoadRescue.dashboard) {
              window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
            }
            if (passwordInput) passwordInput.value = '';

            if (appStatus === 'Submitted' || appStatus === 'Under Review') {
              var submittedDate = app.created_at ? new Date(app.created_at).toLocaleDateString() : 'recently';
              var pendingMsg = 'Your registration application for "' + (app.business_name || 'your workshop') + '" (submitted ' + submittedDate + ') is currently undergoing administrative review. Provider dispatches access will be activated once an administrator verifies and approves your application.';
              showProviderBannerWarning('Application Under Review', pendingMsg);
              if (window.RoadRescue.toast) {
                window.RoadRescue.toast.show({
                  title: 'Application Pending Review',
                  message: 'Your provider application is awaiting administrator approval.',
                  type: 'info',
                  duration: 6000
                });
              }
              return;
            }

            if (appStatus === 'Rejected') {
              var reasonStr = app.rejection_reason ? (' Reason: ' + app.rejection_reason) : '';
              var rejMsg = 'Your provider application for "' + (app.business_name || 'your workshop') + '" was not approved.' + reasonStr;
              showProviderBannerError(
                'Application Not Approved',
                rejMsg,
                '<a href="#/provider-signup" class="btn btn-provider-primary btn-sm">Submit Revised Application &rarr;</a>'
              );
              if (window.RoadRescue.toast) {
                window.RoadRescue.toast.show({
                  title: 'Application Not Approved',
                  message: 'Your previous application was not approved.',
                  type: 'error',
                  duration: 6000
                });
              }
              return;
            }
          }

          // CASE 4: Standard Driver / Customer Account
          await supabase.auth.signOut();
          if (window.RoadRescue.dashboard) {
            window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
          }
          if (passwordInput) passwordInput.value = '';

          var driverMsg = 'Access Denied: The account "' + escapeHtml(authUser.email) + '" is registered as a Driver account, not an authorized service provider.';
          showProviderBannerError(
            'Service Provider Access Only',
            driverMsg,
            '<div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px;">' +
              '<a href="#/login" class="btn btn-primary btn-sm">Driver Sign In &rarr;</a>' +
              '<a href="#/provider-signup" class="btn btn-provider-outline btn-sm">Register as Provider</a>' +
            '</div>'
          );

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Provider Access Only',
              message: 'This account is not registered as a service provider.',
              type: 'warning',
              duration: 5000
            });
          }

        } catch (err) {
          console.error('❌ [Road Rescue Provider Auth] Exception:', err);
          showProviderBannerError('Login Error', err.message || 'An unexpected error occurred.');
        } finally {
          setProviderSubmitting(false);
        }
      });
    }
  }

  // ── Provider Portal Registration & Application Controller ─────
  var providerSignupMapInstance = null;
  var providerSignupMarkerInstance = null;
  var providerSignupGeocodeSeq = 0;

  function initProviderSignupForm() {
    var form = document.getElementById('auth-provider-signup-form');
    var formContainer = document.getElementById('provider-signup-form-container');
    var successContainer = document.getElementById('provider-signup-success-container');
    if (!form) return;

    var ownerNameInput = document.getElementById('provider-signup-owner-name');
    var ownerNameError = document.getElementById('provider-signup-owner-error');
    var businessNameInput = document.getElementById('provider-signup-business-name');
    var businessNameError = document.getElementById('provider-signup-business-error');
    var emailInput = document.getElementById('provider-signup-email');
    var emailError = document.getElementById('provider-signup-email-error');
    var phoneInput = document.getElementById('provider-signup-phone');
    var phoneError = document.getElementById('provider-signup-phone-error');
    var regNumberInput = document.getElementById('provider-signup-reg-number');
    var regNumberError = document.getElementById('provider-signup-reg-error');
    var hoursInput = document.getElementById('provider-signup-hours');
    var passwordInput = document.getElementById('provider-signup-password');
    var passwordError = document.getElementById('provider-signup-password-error');
    var confirmPasswordInput = document.getElementById('provider-signup-confirm-password');
    var confirmPasswordError = document.getElementById('provider-signup-confirm-error');
    var servicesError = document.getElementById('provider-signup-services-error');
    var addressInput = document.getElementById('provider-signup-address');
    var addressError = document.getElementById('provider-signup-address-error');
    var latInput = document.getElementById('provider-signup-lat');
    var lngInput = document.getElementById('provider-signup-lng');
    var coordsError = document.getElementById('provider-signup-coords-error');
    var notesInput = document.getElementById('provider-signup-notes');
    var termsCheck = document.getElementById('provider-signup-terms');
    var termsError = document.getElementById('provider-signup-terms-error');
    var submitBtn = document.getElementById('provider-signup-submit-btn');
    var submitText = document.getElementById('provider-signup-submit-text');
    var bannerContainer = document.getElementById('provider-signup-banner');

    function showSignupBannerError(title, message) {
      if (!bannerContainer) return;
      bannerContainer.innerHTML =
        '<div class="form-alert-banner error" role="alert" style="margin-bottom: var(--space-4);">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>' +
          '<div>' +
            '<strong>' + escapeHtml(title) + '</strong><br>' +
            '<span>' + escapeHtml(message) + '</span>' +
          '</div>' +
        '</div>';
    }

    function clearSignupBanner() {
      if (bannerContainer) bannerContainer.innerHTML = '';
    }

    // Set coordinates on inputs & map
    function setSignupCoords(lat, lng, panMap, doReverseGeocode) {
      var latNum = parseFloat(Number(lat).toFixed(6));
      var lngNum = parseFloat(Number(lng).toFixed(6));
      if (isNaN(latNum) || isNaN(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
        return;
      }

      if (latInput) latInput.value = latNum;
      if (lngInput) lngInput.value = lngNum;
      clearFieldError(latInput, coordsError);

      if (providerSignupMapInstance && typeof L !== 'undefined') {
        if (!providerSignupMarkerInstance) {
          providerSignupMarkerInstance = L.marker([latNum, lngNum], { draggable: true }).addTo(providerSignupMapInstance);
          providerSignupMarkerInstance.on('dragend', function (e) {
            var pos = e.target.getLatLng();
            setSignupCoords(pos.lat, pos.lng, false, true);
          });
        } else {
          providerSignupMarkerInstance.setLatLng([latNum, lngNum]);
          if (!providerSignupMapInstance.hasLayer(providerSignupMarkerInstance)) {
            providerSignupMarkerInstance.addTo(providerSignupMapInstance);
          }
        }
        if (panMap) {
          providerSignupMapInstance.setView([latNum, lngNum], 15, { animate: true });
        }
      }

      if (doReverseGeocode) {
        providerSignupGeocodeSeq++;
        var curSeq = providerSignupGeocodeSeq;
        if (addressInput && !addressInput.value.trim()) {
          addressInput.placeholder = 'Resolving address from map pin...';
        }
        var geocodeUrl = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + encodeURIComponent(latNum) + '&lon=' + encodeURIComponent(lngNum);
        fetch(geocodeUrl)
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            if (curSeq !== providerSignupGeocodeSeq) return;
            if (data && data.display_name && addressInput && !addressInput.value.trim()) {
              addressInput.value = data.display_name.trim();
              setFieldSuccess(addressInput, addressError);
            }
          })
          .catch(function () {});
      }
    }

    // Initialize Leaflet Map
    function initSignupMap() {
      var mapContainer = document.getElementById('provider-signup-map');
      if (!mapContainer || typeof L === 'undefined') return;

      setTimeout(function () {
        if (!providerSignupMapInstance) {
          if (mapContainer._leaflet_id) {
            delete mapContainer._leaflet_id;
          }
          var defaultCenter = [13.0827, 80.2707]; // Default Chennai / Tamil Nadu view
          var defaultZoom = 12;

          var osmTileLayer = L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors'
          });

          providerSignupMapInstance = L.map('provider-signup-map', {
            center: defaultCenter,
            zoom: defaultZoom,
            layers: [osmTileLayer],
            scrollWheelZoom: false
          });

          providerSignupMapInstance.on('click', function (e) {
            setSignupCoords(e.latlng.lat, e.latlng.lng, false, true);
          });

          // Check if coordinates already typed in inputs
          var existingLat = parseFloat(latInput ? latInput.value : '');
          var existingLng = parseFloat(lngInput ? lngInput.value : '');
          if (!isNaN(existingLat) && !isNaN(existingLng)) {
            setSignupCoords(existingLat, existingLng, true, false);
          }
        } else {
          providerSignupMapInstance.invalidateSize();
        }
      }, 150);
    }

    initSignupMap();

    // Attach GPS detection button
    var detectGpsBtn = document.getElementById('btn-provider-signup-detect');
    var detectGpsText = document.getElementById('btn-provider-signup-detect-text');
    if (detectGpsBtn && !detectGpsBtn.dataset.attached) {
      detectGpsBtn.dataset.attached = 'true';
      detectGpsBtn.addEventListener('click', function () {
        if (!navigator.geolocation) {
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({ title: 'GPS Unavailable', message: 'Geolocation is not supported by your browser.', type: 'error' });
          }
          return;
        }

        var origText = detectGpsText ? detectGpsText.textContent : 'Detect Device GPS';
        detectGpsBtn.disabled = true;
        if (detectGpsText) detectGpsText.textContent = 'Locating GPS...';

        navigator.geolocation.getCurrentPosition(
          function (pos) {
            detectGpsBtn.disabled = false;
            if (detectGpsText) detectGpsText.textContent = origText;
            setSignupCoords(pos.coords.latitude, pos.coords.longitude, true, true);
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'GPS Coordinates Set',
                message: 'Coordinates set from device GPS.',
                type: 'success',
                duration: 3500
              });
            }
          },
          function (err) {
            detectGpsBtn.disabled = false;
            if (detectGpsText) detectGpsText.textContent = origText;
            var msg = err.code === 1 ? 'Location permission was denied. Please pin workshop on the map.' : 'Unable to detect GPS position. Please pin workshop on the map.';
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({ title: 'GPS Notice', message: msg, type: 'warning', duration: 4000 });
            }
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
      });
    }

    // Manual coordinate inputs change
    if (latInput && !latInput.dataset.attached) {
      latInput.dataset.attached = 'true';
      latInput.addEventListener('change', function () {
        var latVal = parseFloat(latInput.value);
        var lngVal = parseFloat(lngInput ? lngInput.value : '');
        if (!isNaN(latVal) && !isNaN(lngVal)) {
          setSignupCoords(latVal, lngVal, true, false);
        }
      });
    }

    if (lngInput && !lngInput.dataset.attached) {
      lngInput.dataset.attached = 'true';
      lngInput.addEventListener('change', function () {
        var latVal = parseFloat(latInput ? latInput.value : '');
        var lngVal = parseFloat(lngInput.value);
        if (!isNaN(latVal) && !isNaN(lngVal)) {
          setSignupCoords(latVal, lngVal, true, false);
        }
      });
    }

    // Input listeners for real-time validation
    if (ownerNameInput && !ownerNameInput.dataset.attached) {
      ownerNameInput.dataset.attached = 'true';
      ownerNameInput.addEventListener('input', function () {
        if (ownerNameInput.classList.contains('error') && ownerNameInput.value.trim().length >= 2) {
          setFieldSuccess(ownerNameInput, ownerNameError);
        }
      });
    }

    if (businessNameInput && !businessNameInput.dataset.attached) {
      businessNameInput.dataset.attached = 'true';
      businessNameInput.addEventListener('input', function () {
        if (businessNameInput.classList.contains('error') && businessNameInput.value.trim().length >= 2) {
          setFieldSuccess(businessNameInput, businessNameError);
        }
      });
    }

    if (emailInput && !emailInput.dataset.attached) {
      emailInput.dataset.attached = 'true';
      emailInput.addEventListener('input', function () {
        if (emailInput.classList.contains('error') && isValidEmail(emailInput.value)) {
          setFieldSuccess(emailInput, emailError);
        }
      });
    }

    if (phoneInput && !phoneInput.dataset.attached) {
      phoneInput.dataset.attached = 'true';
      phoneInput.addEventListener('input', function () {
        if (phoneInput.classList.contains('error') && isValidPhone(phoneInput.value)) {
          setFieldSuccess(phoneInput, phoneError);
        }
      });
    }

    if (regNumberInput && !regNumberInput.dataset.attached) {
      regNumberInput.dataset.attached = 'true';
      regNumberInput.addEventListener('input', function () {
        if (regNumberInput.classList.contains('error') && regNumberInput.value.trim().length >= 3) {
          setFieldSuccess(regNumberInput, regNumberError);
        }
      });
    }

    if (passwordInput && !passwordInput.dataset.attached) {
      passwordInput.dataset.attached = 'true';
      passwordInput.addEventListener('input', function () {
        if (passwordInput.classList.contains('error') && passwordInput.value.length >= 8) {
          setFieldSuccess(passwordInput, passwordError);
        }
      });
    }

    if (confirmPasswordInput && !confirmPasswordInput.dataset.attached) {
      confirmPasswordInput.dataset.attached = 'true';
      confirmPasswordInput.addEventListener('input', function () {
        if (confirmPasswordInput.value === passwordInput.value) {
          setFieldSuccess(confirmPasswordInput, confirmPasswordError);
        }
      });
    }

    if (addressInput && !addressInput.dataset.attached) {
      addressInput.dataset.attached = 'true';
      addressInput.addEventListener('input', function () {
        if (addressInput.classList.contains('error') && addressInput.value.trim().length >= 5) {
          setFieldSuccess(addressInput, addressError);
        }
      });
    }

    // Submit handler
    if (!form.dataset.attached) {
      form.dataset.attached = 'true';
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        clearSignupBanner();

        var ownerVal = ownerNameInput ? ownerNameInput.value.trim() : '';
        var businessVal = businessNameInput ? businessNameInput.value.trim() : '';
        var emailVal = emailInput ? emailInput.value.trim() : '';
        var phoneVal = phoneInput ? phoneInput.value.trim() : '';
        var regVal = regNumberInput ? regNumberInput.value.trim() : '';
        var hoursVal = hoursInput ? hoursInput.value.trim() : '24/7';
        var passVal = passwordInput ? passwordInput.value : '';
        var confirmVal = confirmPasswordInput ? confirmPasswordInput.value : '';
        var addressVal = addressInput ? addressInput.value.trim() : '';
        var latVal = latInput ? parseFloat(latInput.value) : NaN;
        var lngVal = lngInput ? parseFloat(lngInput.value) : NaN;
        var notesVal = notesInput ? notesInput.value.trim() : '';
        var termsVal = termsCheck ? termsCheck.checked : false;

        // Selected service checkboxes
        var serviceCheckboxes = document.querySelectorAll('input[name="provider-signup-service"]:checked');
        var selectedServices = [];
        serviceCheckboxes.forEach(function (chk) {
          selectedServices.push(chk.value);
        });

        var hasError = false;
        var firstInvalid = null;

        if (!ownerVal || ownerVal.length < 2) {
          setFieldError(ownerNameInput, ownerNameError, 'Owner or manager full name is required (min 2 characters).');
          hasError = true;
          if (!firstInvalid) firstInvalid = ownerNameInput;
        } else {
          setFieldSuccess(ownerNameInput, ownerNameError);
        }

        if (!businessVal || businessVal.length < 2) {
          setFieldError(businessNameInput, businessNameError, 'Workshop or business name is required.');
          hasError = true;
          if (!firstInvalid) firstInvalid = businessNameInput;
        } else {
          setFieldSuccess(businessNameInput, businessNameError);
        }

        if (!emailVal) {
          setFieldError(emailInput, emailError, 'Business email address is required.');
          hasError = true;
          if (!firstInvalid) firstInvalid = emailInput;
        } else if (!isValidEmail(emailVal)) {
          setFieldError(emailInput, emailError, 'Please enter a valid email address.');
          hasError = true;
          if (!firstInvalid) firstInvalid = emailInput;
        } else {
          setFieldSuccess(emailInput, emailError);
        }

        if (!phoneVal) {
          setFieldError(phoneInput, phoneError, 'Dispatch phone number is required.');
          hasError = true;
          if (!firstInvalid) firstInvalid = phoneInput;
        } else if (!isValidPhone(phoneVal)) {
          setFieldError(phoneInput, phoneError, 'Please enter a valid phone number (10 to 15 digits).');
          hasError = true;
          if (!firstInvalid) firstInvalid = phoneInput;
        } else {
          setFieldSuccess(phoneInput, phoneError);
        }

        if (!regVal) {
          setFieldError(regNumberInput, regNumberError, 'Business license, registration number, or GST # is required.');
          hasError = true;
          if (!firstInvalid) firstInvalid = regNumberInput;
        } else {
          setFieldSuccess(regNumberInput, regNumberError);
        }

        if (!passVal) {
          setFieldError(passwordInput, passwordError, 'Password is required.');
          hasError = true;
          if (!firstInvalid) firstInvalid = passwordInput;
        } else if (passVal.length < 8) {
          setFieldError(passwordInput, passwordError, 'Password must be at least 8 characters.');
          hasError = true;
          if (!firstInvalid) firstInvalid = passwordInput;
        } else {
          setFieldSuccess(passwordInput, passwordError);
        }

        if (!confirmVal) {
          setFieldError(confirmPasswordInput, confirmPasswordError, 'Please confirm your password.');
          hasError = true;
          if (!firstInvalid) firstInvalid = confirmPasswordInput;
        } else if (confirmVal !== passVal) {
          setFieldError(confirmPasswordInput, confirmPasswordError, 'Passwords do not match.');
          hasError = true;
          if (!firstInvalid) firstInvalid = confirmPasswordInput;
        } else {
          setFieldSuccess(confirmPasswordInput, confirmPasswordError);
        }

        if (selectedServices.length === 0) {
          if (servicesError) {
            servicesError.textContent = 'Please select at least one roadside service category.';
            servicesError.classList.remove('hidden');
          }
          hasError = true;
        } else {
          if (servicesError) servicesError.classList.add('hidden');
        }

        if (!addressVal || addressVal.length < 5) {
          setFieldError(addressInput, addressError, 'Physical workshop / depot address is required (at least 5 characters).');
          hasError = true;
          if (!firstInvalid) firstInvalid = addressInput;
        } else {
          setFieldSuccess(addressInput, addressError);
        }

        if (isNaN(latVal) || isNaN(lngVal) || latVal < -90 || latVal > 90 || lngVal < -180 || lngVal > 180) {
          if (coordsError) {
            coordsError.textContent = 'Please pin your workshop location on the map or click "Detect Device GPS".';
            coordsError.classList.remove('hidden');
          }
          hasError = true;
        } else {
          if (coordsError) coordsError.classList.add('hidden');
        }

        if (!termsVal) {
          if (termsError) {
            termsError.textContent = 'You must certify that the details and coordinates are genuine.';
            termsError.classList.remove('hidden');
          }
          hasError = true;
          if (!firstInvalid && termsCheck) firstInvalid = termsCheck;
        } else {
          if (termsError) termsError.classList.add('hidden');
        }

        if (hasError) {
          if (firstInvalid) firstInvalid.focus();
          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Validation Errors',
              message: 'Please review and correct the highlighted fields.',
              type: 'warning'
            });
          }
          return;
        }

        var supabase = window.supabaseClient || (window.RoadRescue.supabase && window.RoadRescue.supabase.client);
        if (!supabase) {
          showSignupBannerError('Supabase Offline', 'Database connection client is not available. Please refresh the page.');
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        if (submitText) submitText.textContent = 'Registering Provider Application...';

        try {
          // 1. Create auth user with metadata (never sending plaintext passwords to database tables)
          var signUpRes = await supabase.auth.signUp({
            email: emailVal,
            password: passVal,
            options: {
              data: {
                full_name: ownerVal,
                phone: phoneVal
              }
            }
          });

          // Immediately clear passwords for security
          if (passwordInput) passwordInput.value = '';
          if (confirmPasswordInput) confirmPasswordInput.value = '';

          if (signUpRes.error) {
            var rawMsg = (signUpRes.error.message || '').toLowerCase();
            var friendlyMsg = signUpRes.error.message;
            if (rawMsg.indexOf('already registered') !== -1 || rawMsg.indexOf('user already exists') !== -1) {
              friendlyMsg = 'An account with this email address already exists. Please sign in via the Provider Sign In page.';
            }
            showSignupBannerError('Registration Failed', friendlyMsg);
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({
                title: 'Registration Error',
                message: friendlyMsg,
                type: 'error',
                duration: 6000
              });
            }
            return;
          }

          var authUser = signUpRes.data ? signUpRes.data.user : null;
          if (authUser && Array.isArray(authUser.identities) && authUser.identities.length === 0) {
            var existMsg = 'An account with this email is already registered. Please sign in at the Provider Sign In page.';
            showSignupBannerError('Account Exists', existMsg);
            if (window.RoadRescue.toast) {
              window.RoadRescue.toast.show({ title: 'Account Exists', message: existMsg, type: 'warning', duration: 6000 });
            }
            return;
          }

          // 2. Submit application into public.provider_applications
          var appPayload = {
            business_name: businessVal,
            business_registration_number: regVal,
            contact_name: ownerVal,
            contact_phone: phoneVal,
            contact_email: emailVal,
            service_types: selectedServices,
            operating_address: addressVal,
            latitude: Number(latVal),
            longitude: Number(lngVal),
            operating_hours: hoursVal || '24/7'
          };

          var insertRes = await supabase.from('provider_applications').insert([appPayload]);

          if (insertRes.error) {
            var appErrMsg = insertRes.error.message || 'Failed to record provider application.';
            console.warn('⚠️ [Road Rescue Provider Signup] provider_applications insert notice:', appErrMsg);
          }

          // 3. Security Rule: Immediately sign out so caller is NOT signed in with driver permissions
          await supabase.auth.signOut();
          if (window.RoadRescue.dashboard) {
            window.RoadRescue.dashboard.setUser({ isLoggedIn: false });
          }

          // 4. Switch view to Application Submitted State
          if (formContainer) formContainer.classList.add('hidden');
          if (successContainer) {
            successContainer.classList.remove('hidden');
            var sBus = document.getElementById('provider-success-business-name');
            var sOwn = document.getElementById('provider-success-owner');
            var sReg = document.getElementById('provider-success-reg');
            var sEml = document.getElementById('provider-success-email');
            if (sBus) sBus.textContent = businessVal;
            if (sOwn) sOwn.textContent = ownerVal;
            if (sReg) sReg.textContent = regVal;
            if (sEml) sEml.textContent = emailVal;
          }

          window.scrollTo({ top: 0, behavior: 'smooth' });

          if (window.RoadRescue.toast) {
            window.RoadRescue.toast.show({
              title: 'Application Submitted!',
              message: 'Provider registration received. Awaiting administrator review.',
              type: 'success',
              duration: 6000
            });
          }

        } catch (signupErr) {
          console.error('❌ [Road Rescue Provider Signup] Exception:', signupErr);
          showSignupBannerError('Unexpected Error', signupErr.message || 'An unexpected error occurred. Please try again.');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
          if (submitText) submitText.textContent = 'Submit Provider Registration Application';
        }
      });
    }
  }

  // ── Public Initialization ─────────────────────────────────────
  function init() {
    initLoginForm();
    initAdminLoginForm();
    initProviderLoginForm();
    initProviderSignupForm();
    initRegisterForm();
    if (window.RoadRescue.admin && typeof window.RoadRescue.admin.initAdminRegisterForm === 'function') {
      window.RoadRescue.admin.initAdminRegisterForm();
    }
    setupAuthListener();
    restoreSession();
  }

  // Export module
  window.RoadRescue.auth = {
    init: init,
    initAdminLoginForm: initAdminLoginForm,
    initProviderLoginForm: initProviderLoginForm,
    initProviderSignupForm: initProviderSignupForm,
    isValidEmail: isValidEmail,
    isValidPhone: isValidPhone,
    signOut: signOut,
    restoreSession: restoreSession,
    verifyAndSyncProfile: verifyAndSyncProfile,
    setupAuthListener: setupAuthListener
  };

})();
