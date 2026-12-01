// Meesho Catalog Autofill Pro - Chrome Side Panel Controller
const DEFAULT_API_BASE = 'http://localhost:5000/api';

let currentView = 'login'; // 'login' | 'signup' | 'workspace' | 'editing'
let authState = {
  token: null,
  apiBase: DEFAULT_API_BASE,
  user: null,
  subscription: null
};
let profiles = [];
let activeProfile = null;
let editingProfile = null;
let scanStatusText = '';
let alertBox = null;

// Default Meesho fields shown if user hasn't scanned a page yet
const DEFAULT_MEESHO_SCHEMA = [
  { label: 'Net Quantity (N)', section: 'PRODUCT DETAILS', fieldType: 'text', matchedKey: 'net_quantity', placeholder: 'e.g. 1 or 5', options: [] },
  { label: 'Included Components', section: 'PRODUCT DETAILS', fieldType: 'text', matchedKey: 'included_components', placeholder: 'Enter Included Components', options: [] },
  { label: 'Generic Name', section: 'PRODUCT DETAILS', fieldType: 'text', matchedKey: 'generic_name', placeholder: 'Enter Generic Name', options: [] },
  { label: 'Net Weight (gms)', section: 'PRODUCT DETAILS', fieldType: 'number', matchedKey: 'weight_grams', placeholder: 'Enter Net Weight (gms)', options: [] },
  { label: 'Product Name', section: 'PRODUCT DETAILS', fieldType: 'textarea', matchedKey: 'product_name', placeholder: 'Enter Product Name', options: [] },
  { label: 'Style code/ Product ID (optional)', section: 'ADDITIONAL INFORMATION', fieldType: 'text', matchedKey: 'style_code', placeholder: 'Enter Style code/ Product ID (optional)', options: [] },
  { label: 'Brand', section: 'ADDITIONAL INFORMATION', fieldType: 'text', matchedKey: 'brand', placeholder: 'Enter Brand', options: [] },
  { label: 'Product Description', section: 'ADDITIONAL INFORMATION', fieldType: 'textarea', matchedKey: 'description', placeholder: 'Enter Product Description', options: [] },
  { label: 'Meesho Price', section: 'SHIPPING & PRICE', fieldType: 'number', matchedKey: 'meesho_price', placeholder: 'Enter Meesho Price', options: [] },
  { label: 'MRP', section: 'SHIPPING & PRICE', fieldType: 'number', matchedKey: 'mrp', placeholder: 'Enter MRP', options: [] },
  { label: 'GST %', section: 'SHIPPING & PRICE', fieldType: 'text', matchedKey: 'gst_percentage', placeholder: 'e.g. 5', options: [] },
  { label: 'HSN Code', section: 'SHIPPING & PRICE', fieldType: 'text', matchedKey: 'hsn_code', placeholder: 'e.g. 6205', options: [] }
];

document.addEventListener('DOMContentLoaded', initSidePanel);

function getStorage(keys) {
  return new Promise(resolve => chrome.storage.local.get(keys, resolve));
}

function setStorage(data) {
  return new Promise(resolve => chrome.storage.local.set(data, resolve));
}

function removeStorage(keys) {
  return new Promise(resolve => chrome.storage.local.remove(keys, resolve));
}

async function initSidePanel() {
  const stored = await getStorage(['authToken', 'apiBaseUrl', 'userProfile']);
  authState.token = stored.authToken || null;
  authState.apiBase = stored.apiBaseUrl || DEFAULT_API_BASE;
  authState.user = stored.userProfile || null;

  if (authState.token) {
    await verifyAndLoad();
  } else {
    currentView = 'login';
    render();
  }
}

async function verifyAndLoad() {
  try {
    const res = await fetch(`${authState.apiBase}/auth/me`, {
      headers: { 'Authorization': `Bearer ${authState.token}` }
    });
    const data = await res.json();
    if (data.success) {
      authState.user = data.user;
      authState.subscription = data.subscription;
      await setStorage({ userProfile: data.user });
      await loadProfiles();
      currentView = 'workspace';
    } else {
      await removeStorage(['authToken', 'userProfile']);
      authState.token = null;
      currentView = 'login';
    }
  } catch (err) {
    if (authState.user) {
      currentView = 'workspace';
    } else {
      currentView = 'login';
    }
  }
  render();
}

async function loadProfiles() {
  if (!authState.token) return;
  try {
    const res = await fetch(`${authState.apiBase}/profiles`, {
      headers: { 'Authorization': `Bearer ${authState.token}` }
    });
    const data = await res.json();
    if (data.success) {
      profiles = data.profiles || [];
      if (activeProfile) {
        activeProfile = profiles.find(p => p.id === activeProfile.id) || null;
      }
    }
  } catch (e) {
    console.warn('Could not load profiles:', e);
  }
}

function setAlert(text, type = 'info') {
  alertBox = { text, type };
  render();
}

function clearAlert() {
  alertBox = null;
}

function escapeHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function render() {
  const body = document.getElementById('sp-body');
  const isAuth = currentView === 'login' || currentView === 'signup';
  body.className = isAuth ? 'sp-body sp-body-auth' : 'sp-body';

  const alertHtml = alertBox
    ? `<div class="sp-alert sp-alert-${alertBox.type}">${escapeHtml(alertBox.text)}</div>`
    : '';

  if (currentView === 'login') {
    body.innerHTML = `
      <h2 class="sp-auth-heading">Welcome Back</h2>
      ${alertHtml}
      <form id="sp-login-form">
        <div class="sp-form-group">
          <label class="sp-label-upper">EMAIL ADDRESS</label>
          <input type="email" id="sp-login-email" class="sp-input" placeholder="name@example.com" required>
        </div>
        <div class="sp-form-group">
          <label class="sp-label-upper">PASSWORD</label>
          <input type="password" id="sp-login-password" class="sp-input" placeholder="••••••••" required>
        </div>
        <button type="submit" class="sp-btn-primary" id="sp-login-btn">Sign In</button>
      </form>
      <div class="sp-auth-switch">
        Don't have an account? <a id="sp-goto-signup">Sign Up</a>
      </div>
    `;
  } else if (currentView === 'signup') {
    body.innerHTML = `
      <h2 class="sp-auth-heading">Create Account</h2>
      ${alertHtml}
      <form id="sp-signup-form">
        <div class="sp-form-group">
          <label class="sp-label-upper">FULL NAME</label>
          <input type="text" id="sp-signup-name" class="sp-input" placeholder="John Doe" required>
        </div>
        <div class="sp-form-group">
          <label class="sp-label-upper">EMAIL ADDRESS</label>
          <input type="email" id="sp-signup-email" class="sp-input" placeholder="name@example.com" required>
        </div>
        <div class="sp-form-group">
          <label class="sp-label-upper">MOBILE NUMBER</label>
          <input type="tel" id="sp-signup-phone" class="sp-input" placeholder="8888000198" required>
        </div>
        <div class="sp-form-group">
          <label class="sp-label-upper">PASSWORD</label>
          <input type="password" id="sp-signup-password" class="sp-input" placeholder="••••••••" required>
        </div>
        <button type="submit" class="sp-btn-primary" id="sp-signup-btn">Create Account</button>
      </form>
      <div class="sp-auth-switch">
        Already have an account? <a id="sp-goto-login">Sign In</a>
      </div>
    `;
  } else if (currentView === 'workspace') {
    const sub = authState.subscription || { isValid: true, isTrial: true, daysRemaining: 7 };
    const expiryRaw = sub.isTrial ? sub.trialEndsAt : sub.expiresAt;
    const expiryFormatted = expiryRaw ? new Date(expiryRaw).toISOString().split('T')[0] : 'N/A';

    const statusText = sub.isValid
      ? (sub.isTrial ? `Active (7-Day Trial • ${sub.daysRemaining}d left)` : 'Active')
      : 'Expired';
    const statusClass = sub.isValid ? 'sp-sub-active' : 'sp-sub-expired';

    const profileOptions = [
      `<option value="">Select a profile...</option>`,
      ...profiles.map(p => `<option value="${p.id}" ${activeProfile && activeProfile.id === p.id ? 'selected' : ''}>${escapeHtml(p.profile_name)}</option>`)
    ].join('');

    const selectedControls = activeProfile ? `
      <button class="sp-btn-primary" id="sp-run-btn" style="margin-top:12px;">⚡ Run Auto Fill</button>
      <div class="sp-action-grid">
        <button class="sp-mini-btn" id="sp-edit-btn">✏️ Edit / Scan</button>
        <button class="sp-mini-btn" id="sp-dup-btn">📄 Copy</button>
        <button class="sp-mini-btn" id="sp-del-btn" style="color:#dc2626;">🗑️ Del</button>
      </div>
    ` : '';

    body.innerHTML = `
      ${alertHtml}

      <!-- TOP CARD: User Profile Management -->
      <div class="sp-card">
        <button class="sp-btn-primary" id="sp-create-profile-btn" style="margin-bottom:14px;">
          <span style="font-size:12px;">◉</span> Create Profile
        </button>

        <div class="sp-form-group" style="margin-bottom:0;">
          <label class="sp-label-upper">CHOOSE PROFILE</label>
          <select id="sp-profile-select" class="sp-input">${profileOptions}</select>
        </div>

        ${selectedControls}

        <div class="sp-divider"></div>

        <div class="sp-io-grid">
          <label class="sp-btn-secondary" style="margin:0; cursor:pointer;">
            📥 Import
            <input type="file" id="sp-import-input" accept=".json" style="display:none;">
          </label>
          <button class="sp-btn-secondary" id="sp-export-btn">📤 Export</button>
        </div>
      </div>

      <!-- MIDDLE CARD: Account & Subscription Details -->
      <div class="sp-card">
        <div class="sp-info-item">
          <div class="sp-label-upper" style="margin-bottom:2px;">NAME</div>
          <div class="sp-info-val">${escapeHtml(authState.user?.fullName || '-')}</div>
        </div>
        <div class="sp-info-item">
          <div class="sp-label-upper" style="margin-bottom:2px;">EMAIL ADDRESS</div>
          <div class="sp-info-val">${escapeHtml(authState.user?.email || '-')}</div>
        </div>
        <div class="sp-info-item">
          <div class="sp-label-upper" style="margin-bottom:2px;">MOBILE NUMBER</div>
          <div class="sp-info-val">${escapeHtml(authState.user?.phone || '-')}</div>
        </div>
        <div class="sp-info-item">
          <div class="sp-label-upper" style="margin-bottom:2px;">SUBSCRIPTION STATUS</div>
          <div class="${statusClass}">${statusText}</div>
          <div class="sp-sub-expiry">Expires on: ${expiryFormatted}</div>
        </div>
      </div>

      <!-- LOGOUT -->
      <button class="sp-logout-outline" id="sp-logout-btn">Logout</button>

      <!-- HELP -->
      <div class="sp-help-section">
        <div class="sp-label-upper" style="margin-bottom:6px;">NEED HELP?</div>
        <div class="sp-help-btns">
          <a href="tel:+919876543210" class="sp-phone-btn">📱 +91 98765 43210</a>
          <a href="https://wa.me/919876543210" target="_blank" class="sp-whatsapp-btn">💬 WhatsApp</a>
        </div>
        <div style="margin-top:10px;">
          <a href="http://localhost:5000/admin" target="_blank" style="font-size:11px; color:#64748b; text-decoration:none;">Open Admin Dashboard ↗</a>
        </div>
      </div>
    `;
  } else if (currentView === 'editing') {
    const fd = editingProfile?.form_data || {};
    const customFields = fd.custom_fields || {};
    const schema = Array.isArray(fd.fields_schema) ? fd.fields_schema : [];
    const hasScannedFields = schema.length > 0;

    // Group fields by Meesho section
    const sections = {};
    schema.forEach(f => {
      const sec = f.section || 'PRODUCT DETAILS';
      if (!sections[sec]) sections[sec] = [];
      sections[sec].push(f);
    });

    let fieldsHtml = '';
    for (const [sectionName, fields] of Object.entries(sections)) {
      fieldsHtml += `<div class="sp-section-label">${escapeHtml(sectionName)}</div>`;
      fields.forEach((f, idx) => {
        const val = (f.matchedKey && fd[f.matchedKey] !== undefined && fd[f.matchedKey] !== '')
          ? fd[f.matchedKey]
          : (customFields[f.label] !== undefined ? customFields[f.label] : '');

        let inputControl = '';
        if (f.fieldType === 'textarea') {
          inputControl = `<textarea class="sp-field-input sp-dynamic-val" data-label="${escapeHtml(f.label)}" data-key="${escapeHtml(f.matchedKey || '')}" rows="2" placeholder="${escapeHtml(f.placeholder)}">${escapeHtml(val)}</textarea>`;
        } else if (f.fieldType === 'select' && f.options && f.options.length > 0) {
          const optsHtml = [`<option value="">Select...</option>`]
            .concat(f.options.map(o => `<option value="${escapeHtml(o.value)}" ${String(val) === String(o.value) ? 'selected' : ''}>${escapeHtml(o.label)}</option>`))
            .join('');
          inputControl = `<select class="sp-field-input sp-dynamic-val" data-label="${escapeHtml(f.label)}" data-key="${escapeHtml(f.matchedKey || '')}">${optsHtml}</select>`;
        } else {
          const inputType = f.fieldType === 'number' ? 'number' : 'text';
          inputControl = `<input type="${inputType}" class="sp-field-input sp-dynamic-val" data-label="${escapeHtml(f.label)}" data-key="${escapeHtml(f.matchedKey || '')}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder)}">`;
        }

        fieldsHtml += `
          <div class="sp-field-row">
            <label class="sp-field-label">${escapeHtml(f.label)}</label>
            <div>${inputControl}</div>
          </div>
        `;
      });
    }

    const step2Html = hasScannedFields ? `
      <!-- STEP 2: FILL VALUES -->
      <div class="sp-step2-bar">STEP 2 — FILL VALUES</div>
      <div class="sp-step2-body">
        ${fieldsHtml}
      </div>

      <button class="sp-save-btn" id="sp-save-profile-btn">💾 Save Profile</button>
    ` : `
      <div style="text-align:center; padding:18px 12px; color:#64748b; font-size:12px; background:#ffffff; border:1px dashed #cbd5e1; border-radius:8px;">
        Click <strong>SCAN MEESHO FORM FIELDS</strong> above to detect the fields on this Meesho listing page.
      </div>
    `;

    body.innerHTML = `
      <div class="sp-edit-topbar">
        <button class="sp-back-btn" id="sp-back-workspace-btn">←</button>
        <span>Editing: <strong>${escapeHtml(editingProfile?.profile_name || '')}</strong></span>
      </div>

      ${alertHtml}

      <!-- STEP 1: SCAN FORM -->
      <div class="sp-step-box">
        <div class="sp-step-title">${hasScannedFields ? 'STEP 1 — SCAN FORM (OPTIONAL)' : 'STEP 1 — SCAN MEESHO FORM'}</div>
        <button class="sp-scan-btn" id="sp-scan-meesho-btn">🔍 SCAN MEESHO FORM FIELDS</button>
        <div class="sp-scan-hint">AUTO RESET BELOW DATA</div>
        ${scanStatusText ? `<div class="sp-scan-status">${escapeHtml(scanStatusText)}</div>` : ''}
      </div>

      ${step2Html}
    `;
  }

  attachListeners();
}

function attachListeners() {
  if (currentView === 'login') {
    document.getElementById('sp-goto-signup')?.addEventListener('click', () => {
      clearAlert();
      currentView = 'signup';
      render();
    });

    document.getElementById('sp-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const email = document.getElementById('sp-login-email').value.trim();
      const password = document.getElementById('sp-login-password').value;
      const btn = document.getElementById('sp-login-btn');
      btn.disabled = true;
      btn.textContent = 'Signing In...';

      try {
        const res = await fetch(`${authState.apiBase}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!data.success) {
          setAlert(data.message || 'Sign in failed', 'error');
          return;
        }
        authState.token = data.token;
        authState.user = data.user;
        authState.subscription = data.subscription;
        await setStorage({ authToken: data.token, userProfile: data.user });
        await loadProfiles();
        currentView = 'workspace';
        render();
      } catch (err) {
        setAlert('Cannot connect to backend server (localhost:5000)', 'error');
      }
    });
  }

  if (currentView === 'signup') {
    document.getElementById('sp-goto-login')?.addEventListener('click', () => {
      clearAlert();
      currentView = 'login';
      render();
    });

    document.getElementById('sp-signup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const full_name = document.getElementById('sp-signup-name').value.trim();
      const email = document.getElementById('sp-signup-email').value.trim();
      const phone = document.getElementById('sp-signup-phone').value.trim();
      const password = document.getElementById('sp-signup-password').value;
      const btn = document.getElementById('sp-signup-btn');
      btn.disabled = true;
      btn.textContent = 'Creating Account...';

      try {
        const res = await fetch(`${authState.apiBase}/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ full_name, email, phone, password })
        });
        const data = await res.json();
        if (!data.success) {
          setAlert(data.message || 'Registration failed', 'error');
          return;
        }
        authState.token = data.token;
        authState.user = data.user;
        authState.subscription = data.subscription;
        await setStorage({ authToken: data.token, userProfile: data.user });
        await loadProfiles();
        currentView = 'workspace';
        render();
      } catch (err) {
        setAlert('Cannot connect to backend server (localhost:5000)', 'error');
      }
    });
  }

  if (currentView === 'workspace') {
    document.getElementById('sp-create-profile-btn')?.addEventListener('click', async () => {
      clearAlert();
      const profileName = window.prompt('Profile name?');
      if (!profileName || !profileName.trim()) return;

      const cleanName = profileName.trim();
      const payload = {
        profile_name: cleanName,
        category_name: 'Product Profile',
        sub_category: '',
        form_data: {
          custom_fields: {},
          fields_schema: []
        }
      };

      try {
        const res = await fetch(`${authState.apiBase}/profiles`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authState.token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          await loadProfiles();
          activeProfile = profiles.find(p => p.id === data.profileId) || null;
          editingProfile = activeProfile ? JSON.parse(JSON.stringify(activeProfile)) : null;
          scanStatusText = '';

          // Trigger Chrome Browser Notification for newly created profile
          chrome.runtime.sendMessage({
            action: 'NOTIFY_PROFILE_CREATED',
            profileName: cleanName
          });

          currentView = 'editing';
          setAlert(`Profile "${cleanName}" created! Click "SCAN MEESHO FORM FIELDS" or fill values below.`, 'success');
        } else {
          setAlert(data.message || 'Failed to create profile', 'error');
        }
      } catch (err) {
        setAlert('Cannot connect to backend server', 'error');
      }
    });

    document.getElementById('sp-profile-select')?.addEventListener('change', (e) => {
      const pid = parseInt(e.target.value, 10);
      activeProfile = profiles.find(p => p.id === pid) || null;
      clearAlert();
      render();
    });

    document.getElementById('sp-run-btn')?.addEventListener('click', async () => {
      if (!authState.subscription?.isValid) {
        setAlert('Your 7-day trial or subscription has expired. Please upgrade.', 'error');
        return;
      }
      if (!activeProfile) return;

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url || !tab.url.includes('supplier.meesho.com')) {
        setAlert('Please open a Meesho product listing page (supplier.meesho.com) first.', 'error');
        return;
      }

      const btn = document.getElementById('sp-run-btn');
      btn.disabled = true;
      btn.textContent = '⏳ Auto-Filling...';

      try {
        const response = await chrome.tabs.sendMessage(tab.id, {
          action: 'RUN_MEESHO_AUTOFILL',
          profile: activeProfile
        });
        if (response && response.success) {
          setAlert(`✔ Auto-filled ${response.filledCount} fields on Meesho!`, 'success');
          fetch(`${authState.apiBase}/logs`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${authState.token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              profile_id: activeProfile.id,
              category_name: activeProfile.profile_name,
              fields_filled_count: response.filledCount,
              status: 'success',
              details: response.report || {}
            })
          }).catch(() => {});
        } else {
          setAlert(response?.message || 'No matching fields found on current Meesho page.', 'error');
        }
      } catch (err) {
        setAlert('Could not reach Meesho page. Reload the Meesho tab and try again.', 'error');
      }
    });

    document.getElementById('sp-edit-btn')?.addEventListener('click', () => {
      if (!activeProfile) return;
      clearAlert();
      scanStatusText = '';
      editingProfile = JSON.parse(JSON.stringify(activeProfile));
      currentView = 'editing';
      render();
    });

    document.getElementById('sp-dup-btn')?.addEventListener('click', async () => {
      if (!activeProfile) return;
      const res = await fetch(`${authState.apiBase}/profiles/${activeProfile.id}/duplicate`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authState.token}` }
      });
      const data = await res.json();
      if (data.success) {
        await loadProfiles();
        setAlert('Profile duplicated!', 'success');
      }
    });

    document.getElementById('sp-del-btn')?.addEventListener('click', async () => {
      if (!activeProfile) return;
      if (!confirm(`Delete profile "${activeProfile.profile_name}"?`)) return;
      const res = await fetch(`${authState.apiBase}/profiles/${activeProfile.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${authState.token}` }
      });
      const data = await res.json();
      if (data.success) {
        activeProfile = null;
        await loadProfiles();
        setAlert('Profile deleted.', 'info');
      }
    });

    document.getElementById('sp-export-btn')?.addEventListener('click', async () => {
      const res = await fetch(`${authState.apiBase}/profiles/export/json`, {
        headers: { 'Authorization': `Bearer ${authState.token}` }
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `meesho_profiles_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setAlert('Profiles exported to JSON!', 'success');
    });

    document.getElementById('sp-import-input')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const parsed = JSON.parse(evt.target.result);
          const imported = Array.isArray(parsed) ? parsed : (parsed.profiles || []);
          const res = await fetch(`${authState.apiBase}/profiles/import/json`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${authState.token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ profiles: imported })
          });
          const data = await res.json();
          if (data.success) {
            await loadProfiles();
            setAlert(data.message, 'success');
          }
        } catch (err) {
          setAlert('Invalid JSON file.', 'error');
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('sp-logout-btn')?.addEventListener('click', async () => {
      await removeStorage(['authToken', 'userProfile']);
      authState.token = null;
      authState.user = null;
      profiles = [];
      activeProfile = null;
      clearAlert();
      currentView = 'login';
      render();
    });
  }

  if (currentView === 'editing') {
    document.getElementById('sp-back-workspace-btn')?.addEventListener('click', () => {
      clearAlert();
      currentView = 'workspace';
      render();
    });

    document.getElementById('sp-scan-meesho-btn')?.addEventListener('click', async () => {
      clearAlert();
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url || !tab.url.includes('supplier.meesho.com')) {
        setAlert('Open a Meesho Add Single Catalog page (supplier.meesho.com) to scan its fields.', 'error');
        return;
      }

      const btn = document.getElementById('sp-scan-meesho-btn');
      btn.disabled = true;
      btn.textContent = 'Scanning Meesho Form...';

      try {
        const res = await chrome.tabs.sendMessage(tab.id, { action: 'SCAN_PAGE_FIELDS' });
        if (res && res.success && res.scannedData) {
          editingProfile.form_data = res.scannedData;
          scanStatusText = `Scan complete! (${res.schemaCount || res.fieldsCount} fields detected)`;
          render();
        } else {
          setAlert('No form fields detected on this page.', 'error');
        }
      } catch (err) {
        setAlert('Could not scan Meesho page. Reload the Meesho tab and try again.', 'error');
      }
    });

    document.getElementById('sp-save-profile-btn')?.addEventListener('click', async () => {
      const formData = {
        ...(editingProfile.form_data || {}),
        custom_fields: { ...(editingProfile.form_data?.custom_fields || {}) }
      };

      document.querySelectorAll('.sp-dynamic-val').forEach(input => {
        const label = input.getAttribute('data-label');
        const key = input.getAttribute('data-key');
        const val = input.value.trim();

        if (label) {
          formData.custom_fields[label] = val;
        }
        if (key) {
          formData[key] = val;
        }
      });

      const payload = {
        profile_name: editingProfile.profile_name,
        category_name: editingProfile.category_name || 'Product Profile',
        sub_category: editingProfile.sub_category || '',
        form_data: formData
      };

      try {
        const res = await fetch(`${authState.apiBase}/profiles/${editingProfile.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${authState.token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          await loadProfiles();
          activeProfile = profiles.find(p => p.id === editingProfile.id) || null;
          currentView = 'workspace';
          setAlert(`Profile "${editingProfile.profile_name}" saved!`, 'success');
        } else {
          setAlert(data.message || 'Failed to save profile', 'error');
        }
      } catch (err) {
        setAlert('Cannot connect to backend server', 'error');
      }
    });
  }
}
