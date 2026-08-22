// =========================================================
// ROAD RESCUE SYSTEM - ADMIN PORTAL JAVASCRIPT
// =========================================================

const API_BASE = window.location.origin.includes('localhost') 
  ? window.location.origin 
  : 'http://localhost:5000';

document.addEventListener('DOMContentLoaded', () => {
  checkAdminSession();

  const handleRoute = () => {
    const hash = window.location.hash.replace('#', '');
    if (hash === 'register') {
      switchTab('register');
    } else if (hash === 'login') {
      switchTab('login');
    }
  };

  handleRoute();
  window.addEventListener('hashchange', handleRoute);

  const logoutBtn = document.getElementById('adminLogoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', handleAdminLogout);
  }
});

// Switch Auth Tabs (Login / Register)
function switchTab(tab) {
  const loginForm = document.getElementById('adminLoginForm');
  const regForm = document.getElementById('adminRegisterForm');
  const tabBtnLogin = document.getElementById('tabBtnLogin');
  const tabBtnRegister = document.getElementById('tabBtnRegister');
  const alertBox = document.getElementById('authAlert');

  alertBox.style.display = 'none';

  if (tab === 'login') {
    loginForm.style.display = 'block';
    regForm.style.display = 'none';
    tabBtnLogin.classList.add('active');
    tabBtnRegister.classList.remove('active');
  } else {
    loginForm.style.display = 'none';
    regForm.style.display = 'block';
    tabBtnLogin.classList.remove('active');
    tabBtnRegister.classList.add('active');
  }
}

// Display Alerts
function showAlert(message, isSuccess = false) {
  const alertBox = document.getElementById('authAlert');
  alertBox.innerText = message;
  alertBox.className = `alert-msg ${isSuccess ? 'alert-success' : 'alert-danger'}`;
  alertBox.style.display = 'block';
}

// Admin Registration Handler
async function handleAdminRegister(e) {
  e.preventDefault();

  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const role = document.getElementById('regRole').value;
  const department = document.getElementById('regDept').value.trim();
  const passcode = document.getElementById('regPasscode').value.trim();

  if (!name || !email || !password || !passcode) {
    showAlert('Please fill in all required fields.');
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/admin/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role, department, passcode })
    });

    const data = await res.json();

    if (!res.ok) {
      showAlert(data.error || 'Admin Registration failed.');
      return;
    }

    showAlert('✅ Admin Account created successfully! Please login.', true);
    setTimeout(() => {
      document.getElementById('loginEmail').value = email;
      switchTab('login');
    }, 1500);

  } catch (err) {
    console.error('Registration error:', err);
    showAlert('Unable to connect to server. Please try again.');
  }
}

// Admin Login Handler
async function handleAdminLogin(e) {
  e.preventDefault();

  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const passcode = document.getElementById('loginPasscode').value.trim();

  if (!email || !password) {
    showAlert('Please enter your Work Email and Password.');
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, passcode })
    });

    const data = await res.json();

    if (!res.ok) {
      showAlert(data.error || 'Authentication failed.');
      return;
    }

    // Save session
    localStorage.setItem('road_rescue_admin', JSON.stringify(data.admin));
    localStorage.setItem('road_rescue_admin_token', data.token);

    showAlert('✅ Authentication successful! Redirecting to Command Center...', true);
    setTimeout(() => {
      renderAdminDashboard(data.admin);
    }, 800);

  } catch (err) {
    console.error('Login error:', err);
    showAlert('Unable to connect to server. Please try again.');
  }
}

// Check Active Session
function checkAdminSession() {
  const savedAdmin = localStorage.getItem('road_rescue_admin');
  if (savedAdmin) {
    try {
      const admin = JSON.parse(savedAdmin);
      renderAdminDashboard(admin);
    } catch (e) {
      localStorage.removeItem('road_rescue_admin');
    }
  }
}

// Render Dashboard View
function renderAdminDashboard(admin) {
  document.getElementById('adminAuthSection').style.display = 'none';
  document.getElementById('adminDashboardSection').style.display = 'block';

  // Header display
  document.getElementById('adminUserDisplay').style.display = 'flex';
  document.getElementById('adminNameLabel').innerText = `${admin.name} (${admin.role || 'Admin'})`;
  document.getElementById('adminLogoutBtn').style.display = 'inline-flex';

  // Load Data
  loadDashboardStats();
  loadIncidentsQueue();
  loadUsersTable();
}

// Admin Logout
function handleAdminLogout() {
  localStorage.removeItem('road_rescue_admin');
  localStorage.removeItem('road_rescue_admin_token');

  document.getElementById('adminAuthSection').style.display = 'block';
  document.getElementById('adminDashboardSection').style.display = 'none';
  document.getElementById('adminUserDisplay').style.display = 'none';
  document.getElementById('adminLogoutBtn').style.display = 'none';

  switchTab('login');
  showAlert('Logged out of Admin Portal.', true);
}

// Fetch Metrics
async function loadDashboardStats() {
  try {
    const res = await fetch(`${API_BASE}/api/admin/stats`);
    if (!res.ok) return;
    const stats = await res.json();

    document.getElementById('metricActiveIncidents').innerText = stats.activeIncidents;
    document.getElementById('metricDispatched').innerText = stats.dispatchedRescues;
    document.getElementById('metricResponseTime').innerText = stats.avgResponseTime;
    document.getElementById('metricTotalUsers').innerText = stats.totalUsers.toLocaleString();
  } catch (err) {
    console.error('Failed to load stats:', err);
  }
}

// Fetch Incidents Queue
async function loadIncidentsQueue() {
  const container = document.getElementById('incidentsQueueContainer');
  container.innerHTML = '<p style="color: var(--text-muted); font-size: 0.9rem;"><i class="fa-solid fa-spinner fa-spin"></i> Loading incident queue...</p>';

  try {
    const res = await fetch(`${API_BASE}/api/admin/incidents`);
    if (!res.ok) return;
    const incidents = await res.json();

    if (!incidents || incidents.length === 0) {
      container.innerHTML = '<p style="color: var(--text-muted); font-size: 0.9rem;">No active emergency SOS signals or shop dispatch requests.</p>';
      return;
    }

    container.innerHTML = incidents.map(inc => `
      <div class="incident-item">
        <div class="incident-details">
          <h5>
            <i class="fa-solid fa-truck-medical" style="color: var(--accent-red);"></i>
            ${inc.type}
            <span class="badge-severity ${inc.status === 'PENDING_APPROVAL' ? 'sev-high' : (inc.status === 'REJECTED' ? 'sev-critical' : 'sev-critical')}">
              ${inc.status === 'PENDING_APPROVAL' ? '⏳ PENDING USER DISPATCH' : (inc.status === 'REJECTED' ? '❌ REJECTED' : '🟢 APPROVED')}
            </span>
          </h5>
          <div class="incident-meta">
            <span><i class="fa-solid fa-user"></i> Driver: <strong>${inc.userName || 'Alex Rivera'}</strong> (${inc.userMobile || '+919876543210'})</span>
            <span><i class="fa-solid fa-store"></i> ${inc.locationName || 'Local Provider'}</span>
          </div>
          ${inc.note ? `<div style="font-size: 0.82rem; color: var(--text-muted); margin-top: 0.3rem;">📝 Note: "${inc.note}"</div>` : ''}
          ${inc.dispatchedUnit ? `<div style="font-size: 0.82rem; color: #6ee7b7; margin-top: 0.3rem;">🚑 Dispatched: <strong>${inc.dispatchedUnit}</strong></div>` : ''}
        </div>
        <div style="display: flex; gap: 0.4rem;">
          ${inc.status === 'DISPATCHED' 
            ? `<button class="btn btn-secondary" disabled style="opacity: 0.7;"><i class="fa-solid fa-check-double"></i> Approved & En Route</button>`
            : (inc.status === 'REJECTED' 
                ? `<button class="btn btn-secondary" disabled style="opacity: 0.6; color: #fca5a5;"><i class="fa-solid fa-xmark"></i> Request Declined</button>`
                : `<button class="btn btn-primary" style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 0.5rem 0.8rem; font-size: 0.82rem;" onclick="dispatchUnit('${inc.id}', 'ACCEPT')"><i class="fa-solid fa-check"></i> Accept & Dispatch</button>
                   <button class="btn btn-secondary" style="background: rgba(239, 68, 68, 0.2); border-color: var(--accent-red); color: #fca5a5; padding: 0.5rem 0.8rem; font-size: 0.82rem;" onclick="dispatchUnit('${inc.id}', 'REJECT')"><i class="fa-solid fa-xmark"></i> Reject</button>`
              )
          }
        </div>
      </div>
    `).join('');

  } catch (err) {
    console.error('Failed to load incidents:', err);
    container.innerHTML = '<p style="color: #fca5a5; font-size: 0.9rem;">Error loading incidents.</p>';
  }
}

// Dispatch Emergency Action
async function dispatchUnit(incidentId, action = 'ACCEPT') {
  try {
    const res = await fetch(`${API_BASE}/api/admin/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        incidentId,
        action,
        unitName: action === 'ACCEPT' ? 'Rescue Assistance Unit Alpha #01' : null
      })
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Failed to update dispatch status.');
      return;
    }

    loadIncidentsQueue();
    loadDashboardStats();
  } catch (err) {
    console.error('Dispatch error:', err);
  }
}
      return;
    }

    alert(`🚨 SUCCESS: ${data.message}`);
    loadIncidentsQueue();
    loadDashboardStats();
  } catch (err) {
    console.error('Dispatch error:', err);
  }
}

// Fetch Users Table
async function loadUsersTable() {
  const tbody = document.getElementById('usersTableBody');
  tbody.innerHTML = '<tr><td colspan="7" style="color: var(--text-muted);"><i class="fa-solid fa-spinner fa-spin"></i> Loading users...</td></tr>';

  try {
    const res = await fetch(`${API_BASE}/api/admin/users`);
    if (!res.ok) return;
    const users = await res.json();

    if (!users || users.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="color: var(--text-muted);">No users found.</td></tr>';
      return;
    }

    tbody.innerHTML = users.map(u => `
      <tr>
        <td><code>${u.id}</code></td>
        <td><strong>${u.name}</strong></td>
        <td>${u.email} <br><small style="color: var(--text-muted);">${u.mobileNumber || 'N/A'}</small></td>
        <td>${u.vehicleModel || 'Tesla Model Y (2023)'}</td>
        <td><span style="background: rgba(59, 130, 246, 0.2); padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 600;">${u.licensePlate || '8XYZ98'}</span></td>
        <td><strong style="color: var(--accent-red);">${u.bloodGroup || 'O+'}</strong></td>
        <td>${u.conditions || 'None'}</td>
      </tr>
    `).join('');

  } catch (err) {
    console.error('Failed to load users:', err);
  }
}
