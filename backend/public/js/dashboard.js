// Admin Dashboard Single Page Application Logic
const API_BASE = window.location.origin + '/api';
let adminToken = localStorage.getItem('meesho_admin_token') || null;
let currentUsers = [];
let currentPlans = [];

// DOM Elements
const authView = document.getElementById('auth-view');
const appLayout = document.getElementById('app-layout');
const loginForm = document.getElementById('login-form');
const logoutBtn = document.getElementById('logout-btn');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  if (adminToken) {
    verifyAndLoad();
  } else {
    showAuth();
  }

  // Setup login handler
  loginForm.addEventListener('submit', handleLogin);
  logoutBtn.addEventListener('click', handleLogout);

  // Nav routing
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const target = item.getAttribute('data-view');
      switchView(target);
    });
  });

  // Search and filter listeners
  const searchInput = document.getElementById('user-search');
  if (searchInput) {
    searchInput.addEventListener('input', () => filterUsers());
  }
  const statusFilter = document.getElementById('user-status-filter');
  if (statusFilter) {
    statusFilter.addEventListener('change', () => filterUsers());
  }
});

function showAuth() {
  authView.style.display = 'flex';
  appLayout.style.display = 'none';
}

function showApp() {
  authView.style.display = 'none';
  appLayout.style.display = 'flex';
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('admin-email').value;
  const password = document.getElementById('admin-password').value;
  const errorEl = document.getElementById('login-error');
  errorEl.style.display = 'none';

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (!data.success) {
      errorEl.textContent = data.message || 'Login failed';
      errorEl.style.display = 'block';
      return;
    }

    if (data.user.role !== 'admin') {
      errorEl.textContent = 'Access restricted: Only administrators can access this portal.';
      errorEl.style.display = 'block';
      return;
    }

    adminToken = data.token;
    localStorage.setItem('meesho_admin_token', adminToken);
    verifyAndLoad();
  } catch (err) {
    errorEl.textContent = 'Failed to connect to backend server';
    errorEl.style.display = 'block';
  }
}

function handleLogout() {
  adminToken = null;
  localStorage.removeItem('meesho_admin_token');
  showAuth();
}

async function verifyAndLoad() {
  try {
    const res = await fetch(`${API_BASE}/admin/stats`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    if (res.status === 401 || res.status === 403) {
      handleLogout();
      return;
    }
    const data = await res.json();
    if (data.success) {
      showApp();
      renderStats(data.stats);
      loadUsers();
      loadPlans();
      loadPayments();
    } else {
      handleLogout();
    }
  } catch (e) {
    console.error(e);
    handleLogout();
  }
}

function switchView(viewName) {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelector(`[data-view="${viewName}"]`)?.classList.add('active');

  document.querySelectorAll('.view-panel').forEach(p => p.style.display = 'none');
  const panel = document.getElementById(`view-${viewName}`);
  if (panel) panel.style.display = 'block';

  if (viewName === 'users') loadUsers();
  if (viewName === 'plans') loadPlans();
  if (viewName === 'payments') loadPayments();
  if (viewName === 'overview') refreshDashboard();
}

async function refreshDashboard() {
  const res = await fetch(`${API_BASE}/admin/stats`, {
    headers: { 'Authorization': `Bearer ${adminToken}` }
  });
  const data = await res.json();
  if (data.success) {
    renderStats(data.stats);
    renderRecentUsers(data.recentSignups || []);
  }
}

function renderStats(stats) {
  document.getElementById('stat-total-users').textContent = stats.totalUsers || 0;
  document.getElementById('stat-active-trials').textContent = stats.trialUsers || 0;
  document.getElementById('stat-paid-users').textContent = stats.paidUsers || 0;
  document.getElementById('stat-expired-users').textContent = stats.expiredUsers || 0;
  document.getElementById('stat-revenue').textContent = '₹' + Number(stats.totalRevenue || 0).toLocaleString();
  document.getElementById('stat-profiles').textContent = stats.totalProfiles || 0;
  document.getElementById('stat-listings').textContent = stats.totalListingsLogged || 0;
}

function renderRecentUsers(users) {
  const tbody = document.getElementById('recent-users-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  users.forEach(u => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(u.full_name)}</strong><br><small style="color:#64748b">${escapeHtml(u.email)}</small></td>
      <td>${escapeHtml(u.phone)}</td>
      <td>${getStatusBadge(u.subscription_status, u.is_active)}</td>
      <td>${new Date(u.created_at).toLocaleDateString()}</td>
      <td><button class="btn btn-secondary btn-sm" onclick="openUserDetailsModal(${u.id})">Inspect</button></td>
    `;
    tbody.appendChild(tr);
  });
}

async function loadUsers() {
  try {
    const res = await fetch(`${API_BASE}/admin/users`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (data.success) {
      currentUsers = data.users;
      filterUsers();
    }
  } catch (err) {
    console.error('Failed to load users:', err);
  }
}

function filterUsers() {
  const searchTerm = (document.getElementById('user-search')?.value || '').toLowerCase();
  const statusFilter = document.getElementById('user-status-filter')?.value || 'all';

  const filtered = currentUsers.filter(u => {
    const matchSearch =
      u.full_name.toLowerCase().includes(searchTerm) ||
      u.email.toLowerCase().includes(searchTerm) ||
      u.phone.toLowerCase().includes(searchTerm);

    const matchStatus = statusFilter === 'all' || u.subscription_status === statusFilter || (statusFilter === 'deactivated' && u.is_active === 0);
    return matchSearch && matchStatus;
  });

  renderUsersTable(filtered);
}

function renderUsersTable(users) {
  const tbody = document.getElementById('users-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (users.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:30px; color:#64748b">No users found matching current filters.</td></tr>`;
    return;
  }

  users.forEach(u => {
    const isLiveActive = u.liveStatus?.isValid;
    const remainingDays = u.liveStatus?.daysRemaining ?? '-';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>#${u.id}</td>
      <td>
        <strong>${escapeHtml(u.full_name)}</strong>
        <div style="font-size:12px; color:#64748b">${escapeHtml(u.email)}</div>
        <div style="font-size:11px; color:#94a3b8">${escapeHtml(u.phone)}</div>
      </td>
      <td>
        ${getStatusBadge(u.subscription_status, u.is_active)}
        <div style="font-size:11px; margin-top:4px; color:#64748b">
          ${u.plan_name || 'Free Trial'}
        </div>
      </td>
      <td>
        <span style="font-weight:700; color:${isLiveActive ? '#15803d' : '#b91c1c'}">
          ${remainingDays} days
        </span>
        <div style="font-size:11px; color:#64748b">
          ${u.trial_ends_at ? 'Trial: ' + new Date(u.trial_ends_at).toLocaleDateString() : ''}
        </div>
      </td>
      <td>
        <span class="badge" style="background:#e0f2fe; color:#0369a1">${u.profile_count || 0} Profiles</span>
      </td>
      <td>${new Date(u.created_at).toLocaleDateString()}</td>
      <td>
        <div style="display:flex; gap:6px; flex-wrap:wrap">
          <button class="btn btn-secondary btn-sm" onclick="openExtendTrialModal(${u.id}, '${escapeHtml(u.full_name)}', '${u.trial_ends_at}')">
            ⏳ Trial
          </button>
          <button class="btn btn-secondary btn-sm" onclick="openModifySubModal(${u.id}, '${escapeHtml(u.full_name)}', '${u.subscription_status}', ${u.current_plan_id || 1})">
            ⭐ Plan
          </button>
          <button class="btn ${u.is_active ? 'btn-warning' : 'btn-success'} btn-sm" onclick="toggleActiveStatus(${u.id}, ${u.is_active ? 0 : 1})">
            ${u.is_active ? 'Deactivate' : 'Activate'}
          </button>
          <button class="btn btn-secondary btn-sm" onclick="openUserDetailsModal(${u.id})">
            🔍 Details
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function getStatusBadge(status, isActive) {
  if (isActive === 0) {
    return `<span class="badge badge-inactive">Deactivated</span>`;
  }
  if (status === 'trial') {
    return `<span class="badge badge-trial">7-Day Trial</span>`;
  }
  if (status === 'active') {
    return `<span class="badge badge-active">Active Paid</span>`;
  }
  if (status === 'expired') {
    return `<span class="badge badge-expired">Expired</span>`;
  }
  return `<span class="badge badge-inactive">${status || 'Unknown'}</span>`;
}

// User Actions
async function toggleActiveStatus(userId, newStatus) {
  const actionText = newStatus === 1 ? 'activate' : 'deactivate';
  if (!confirm(`Are you sure you want to ${actionText} this user's account?`)) return;

  try {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/toggle-status`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ is_active: newStatus })
    });
    const data = await res.json();
    alert(data.message);
    loadUsers();
    refreshDashboard();
  } catch (e) {
    alert('Failed to update user status');
  }
}

// Extend Trial Modal
function openExtendTrialModal(userId, name, currentTrialEnd) {
  const modal = document.getElementById('extend-trial-modal');
  document.getElementById('trial-user-id').value = userId;
  document.getElementById('trial-user-name').textContent = name;
  document.getElementById('trial-current-end').textContent = currentTrialEnd ? new Date(currentTrialEnd).toLocaleString() : 'N/A';
  modal.style.display = 'flex';
}

async function submitExtendTrial() {
  const userId = document.getElementById('trial-user-id').value;
  const days = document.getElementById('trial-add-days').value;
  const customDate = document.getElementById('trial-custom-date').value;

  const payload = {};
  if (customDate) {
    payload.custom_trial_end_date = customDate;
  } else {
    payload.additional_days = parseInt(days, 10);
  }

  try {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/modify-trial`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    alert(data.message);
    closeModals();
    loadUsers();
    refreshDashboard();
  } catch (e) {
    alert('Failed to extend trial period');
  }
}

// Modify Subscription Modal
function openModifySubModal(userId, name, currentStatus, currentPlanId) {
  const modal = document.getElementById('modify-sub-modal');
  document.getElementById('sub-user-id').value = userId;
  document.getElementById('sub-user-name').textContent = name;
  document.getElementById('sub-status-select').value = currentStatus;
  document.getElementById('sub-plan-select').value = currentPlanId;
  modal.style.display = 'flex';
}

async function submitModifySub() {
  const userId = document.getElementById('sub-user-id').value;
  const status = document.getElementById('sub-status-select').value;
  const planId = document.getElementById('sub-plan-select').value;
  const addDays = document.getElementById('sub-add-days').value;
  const customExp = document.getElementById('sub-custom-exp').value;

  const payload = {
    subscription_status: status,
    plan_id: parseInt(planId, 10)
  };

  if (customExp) {
    payload.custom_expires_at = customExp;
  } else if (addDays) {
    payload.add_days = parseInt(addDays, 10);
  }

  try {
    const res = await fetch(`${API_BASE}/admin/users/${userId}/modify-subscription`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    alert(data.message);
    closeModals();
    loadUsers();
    refreshDashboard();
  } catch (e) {
    alert('Failed to modify subscription');
  }
}

// User Details Modal
async function openUserDetailsModal(userId) {
  const modal = document.getElementById('user-details-modal');
  const content = document.getElementById('user-details-content');
  content.innerHTML = '<div style="text-align:center; padding:30px;">Loading user profile details...</div>';
  modal.style.display = 'flex';

  try {
    const res = await fetch(`${API_BASE}/admin/users/${userId}`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (!data.success) {
      content.innerHTML = `<div style="color:red">Error: ${data.message}</div>`;
      return;
    }

    const { user, liveStatus, profiles, payments, logs } = data;
    content.innerHTML = `
      <div style="margin-bottom:20px;">
        <h3 style="font-size:20px;">${escapeHtml(user.full_name)}</h3>
        <p style="color:#64748b">${escapeHtml(user.email)} | ${escapeHtml(user.phone)} | Joined: ${new Date(user.created_at).toLocaleDateString()}</p>
        <div style="margin-top:8px;">
          ${getStatusBadge(user.subscription_status, user.is_active)}
          <span style="font-size:13px; margin-left:10px;">Status: <strong>${liveStatus.isValid ? 'Valid' : 'Expired/Inactive'}</strong> (${liveStatus.daysRemaining} days left)</span>
        </div>
      </div>

      <div style="margin-top:20px;">
        <h4 style="margin-bottom:10px; font-size:15px; border-bottom:1px solid #e2e8f0; padding-bottom:6px;">Category Profiles (${profiles.length})</h4>
        ${profiles.length === 0 ? '<p style="color:#94a3b8">No profiles created yet.</p>' : `
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${profiles.map(p => `
              <div style="background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #e2e8f0;">
                <div style="display:flex; justify-content:space-between;">
                  <strong>${escapeHtml(p.profile_name)}</strong>
                  <span class="badge" style="background:#e0f2fe; color:#0369a1">${escapeHtml(p.category_name)}</span>
                </div>
                <div style="font-size:12px; color:#64748b; margin-top:4px;">
                  Sub-Category: ${escapeHtml(p.sub_category || 'N/A')} | MRP: ₹${p.form_data?.mrp || 'N/A'} | Meesho Price: ₹${p.form_data?.meesho_price || 'N/A'}
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <div style="margin-top:20px;">
        <h4 style="margin-bottom:10px; font-size:15px; border-bottom:1px solid #e2e8f0; padding-bottom:6px;">Payment Records (${payments.length})</h4>
        ${payments.length === 0 ? '<p style="color:#94a3b8">No paid transactions recorded.</p>' : `
          <table style="font-size:12px;">
            <tr><th>Amount</th><th>Method</th><th>Txn ID</th><th>Date</th><th>Status</th></tr>
            ${payments.map(pm => `
              <tr>
                <td>₹${pm.amount}</td>
                <td>${pm.payment_method}</td>
                <td><code>${pm.transaction_id}</code></td>
                <td>${new Date(pm.created_at).toLocaleDateString()}</td>
                <td><span class="badge badge-active">${pm.status}</span></td>
              </tr>
            `).join('')}
          </table>
        `}
      </div>

      <div style="margin-top:20px;">
        <h4 style="margin-bottom:10px; font-size:15px; border-bottom:1px solid #e2e8f0; padding-bottom:6px;">Recent Automation Listings (${logs.length})</h4>
        ${logs.length === 0 ? '<p style="color:#94a3b8">No listing runs logged yet.</p>' : `
          <table style="font-size:12px;">
            <tr><th>Category</th><th>Fields Filled</th><th>Status</th><th>Timestamp</th></tr>
            ${logs.map(l => `
              <tr>
                <td>${escapeHtml(l.category_name || 'General')}</td>
                <td><strong>${l.fields_filled_count}</strong> fields</td>
                <td><span class="badge ${l.status === 'success' ? 'badge-active' : 'badge-trial'}">${l.status}</span></td>
                <td>${new Date(l.created_at).toLocaleString()}</td>
              </tr>
            `).join('')}
          </table>
        `}
      </div>
    `;
  } catch (err) {
    content.innerHTML = `<div style="color:red">Failed to load user info</div>`;
  }
}

// Plans Management
async function loadPlans() {
  try {
    const res = await fetch(`${API_BASE}/admin/plans`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (data.success) {
      currentPlans = data.plans;
      renderPlansTable(data.plans);
    }
  } catch (err) {
    console.error('Failed to load plans:', err);
  }
}

function renderPlansTable(plans) {
  const container = document.getElementById('plans-grid');
  if (!container) return;
  container.innerHTML = '';

  plans.forEach(p => {
    let features = [];
    try { features = JSON.parse(p.features); } catch (e) { features = []; }

    const div = document.createElement('div');
    div.className = 'card';
    div.style.padding = '24px';
    div.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:14px;">
        <div>
          <h3 style="font-size:18px;">${escapeHtml(p.name)}</h3>
          <p style="font-size:13px; color:#64748b">${escapeHtml(p.description || '')}</p>
        </div>
        <span class="badge ${p.is_active ? 'badge-active' : 'badge-inactive'}">${p.is_active ? 'Active' : 'Disabled'}</span>
      </div>
      <div style="font-size:28px; font-weight:800; color:#e11d48; margin-bottom:12px;">
        ₹${p.price} <span style="font-size:14px; font-weight:400; color:#64748b">/ ${p.duration_days} days</span>
      </div>
      <ul style="padding-left:18px; font-size:13px; color:#334155; margin-bottom:20px; line-height:1.6;">
        ${features.map(f => `<li>${escapeHtml(f)}</li>`).join('')}
      </ul>
      <button class="btn btn-secondary btn-sm w-100" onclick="openEditPlanModal(${p.id})">Edit Plan Details</button>
    `;
    container.appendChild(div);
  });
}

function openEditPlanModal(planId) {
  const plan = currentPlans.find(p => p.id === planId);
  if (!plan) return;

  const modal = document.getElementById('edit-plan-modal');
  document.getElementById('plan-id').value = plan.id;
  document.getElementById('plan-name').value = plan.name;
  document.getElementById('plan-price').value = plan.price;
  document.getElementById('plan-days').value = plan.duration_days;
  document.getElementById('plan-desc').value = plan.description || '';
  modal.style.display = 'flex';
}

async function submitEditPlan() {
  const planId = document.getElementById('plan-id').value;
  const name = document.getElementById('plan-name').value;
  const price = parseFloat(document.getElementById('plan-price').value);
  const duration_days = parseInt(document.getElementById('plan-days').value, 10);
  const description = document.getElementById('plan-desc').value;

  try {
    const res = await fetch(`${API_BASE}/admin/plans/${planId}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name, price, duration_days, description, is_active: 1 })
    });
    const data = await res.json();
    alert(data.message);
    closeModals();
    loadPlans();
  } catch (e) {
    alert('Failed to update plan');
  }
}

// Payments Log
async function loadPayments() {
  try {
    const res = await fetch(`${API_BASE}/admin/payments`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const data = await res.json();
    if (data.success) {
      renderPaymentsTable(data.payments);
    }
  } catch (err) {
    console.error('Failed to load payments:', err);
  }
}

function renderPaymentsTable(payments) {
  const tbody = document.getElementById('payments-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (payments.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px; color:#64748b">No payments recorded yet.</td></tr>`;
    return;
  }

  payments.forEach(p => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>#${p.id}</td>
      <td><strong>${escapeHtml(p.user_name)}</strong><br><small style="color:#64748b">${escapeHtml(p.user_email)}</small></td>
      <td><strong>₹${p.amount}</strong></td>
      <td>${p.plan_name || 'Custom Plan'}</td>
      <td>${p.payment_method}</td>
      <td><code>${p.transaction_id}</code></td>
      <td><span class="badge badge-active">${p.status}</span></td>
      <td>${new Date(p.created_at).toLocaleString()}</td>
    `;
    tbody.appendChild(tr);
  });
}

function closeModals() {
  document.querySelectorAll('.modal-backdrop').forEach(m => m.style.display = 'none');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
