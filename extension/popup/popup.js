// Meesho Auto-Lister Pro - Popup Controller Logic
const DEFAULT_API_BASE = 'http://localhost:5000/api';

let currentProfiles = [];
let selectedProfile = null;
let currentAuth = null;
let currentTabInfo = null;

// DOM Elements
const authContainer = document.getElementById('auth-container');
const mainContainer = document.getElementById('main-container');
const alertBanner = document.getElementById('alert-banner');
const subBadge = document.getElementById('sub-badge');
const tabNotice = document.getElementById('meesho-tab-notice');
const tabStatusIcon = document.getElementById('tab-status-icon');
const tabStatusText = document.getElementById('tab-status-text');

// Initialize on DOM load
document.addEventListener('DOMContentLoaded', async () => {
  setupEventListeners();
  await checkActiveTab();
  await checkAuthStatus();
});

function setupEventListeners() {
  // Auth tab switching
  document.getElementById('tab-login-btn').addEventListener('click', () => switchAuthTab('login'));
  document.getElementById('tab-signup-btn').addEventListener('click', () => switchAuthTab('signup'));

  // Auth form submissions
  document.getElementById('login-form').addEventListener('submit', handleLogin);
  document.getElementById('signup-form').addEventListener('submit', handleSignup);
  document.getElementById('logout-btn').addEventListener('click', handleLogout);

  // Profile select change
  document.getElementById('profile-select').addEventListener('change', (e) => {
    const profileId = parseInt(e.target.value, 10);
    selectedProfile = currentProfiles.find(p => p.id === profileId) || null;
    renderProfilePreview(selectedProfile);
  });

  // 1-Click Auto Fill Button
  document.getElementById('run-autofill-btn').addEventListener('click', handleRunAutoFill);

  // Scan current page
  document.getElementById('scan-page-btn').addEventListener('click', handleScanPage);

  // Profile CRUD buttons
  document.getElementById('create-profile-btn').addEventListener('click', () => openProfileModal());
  document.getElementById('edit-profile-btn').addEventListener('click', () => {
    if (selectedProfile) openProfileModal(selectedProfile);
    else showAlert('Please select a profile to edit', 'warning');
  });
  document.getElementById('duplicate-profile-btn').addEventListener('click', handleDuplicateProfile);
  document.getElementById('delete-profile-btn').addEventListener('click', handleDeleteProfile);

  // Profile Modal buttons
  document.getElementById('close-modal-btn').addEventListener('click', closeProfileModal);
  document.getElementById('cancel-profile-btn').addEventListener('click', closeProfileModal);
  document.getElementById('save-profile-btn').addEventListener('click', handleSaveProfile);

  // Import / Export
  document.getElementById('export-json-btn').addEventListener('click', handleExportJson);
  document.getElementById('import-json-input').addEventListener('change', handleImportJson);
}

function switchAuthTab(type) {
  const loginBtn = document.getElementById('tab-login-btn');
  const signupBtn = document.getElementById('tab-signup-btn');
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');

  if (type === 'login') {
    loginBtn.classList.add('active');
    signupBtn.classList.remove('active');
    loginForm.style.display = 'block';
    signupForm.style.display = 'none';
  } else {
    signupBtn.classList.add('active');
    loginBtn.classList.remove('active');
    signupForm.style.display = 'block';
    loginForm.style.display = 'none';
  }
}

async function getStored(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

async function setStored(data) {
  return new Promise((resolve) => chrome.storage.local.set(data, resolve));
}

async function checkAuthStatus() {
  const stored = await getStored(['authToken', 'apiBaseUrl', 'userProfile']);
  const token = stored.authToken;
  const apiBase = stored.apiBaseUrl || DEFAULT_API_BASE;

  if (!token) {
    showLoggedOut();
    return;
  }

  try {
    const res = await fetch(`${apiBase}/auth/me`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();

    if (!data.success) {
      showLoggedOut();
      return;
    }

    currentAuth = {
      token,
      apiBase,
      user: data.user,
      subscription: data.subscription,
      plan: data.plan
    };

    await setStored({ userProfile: data.user });
    showLoggedIn(currentAuth);
    await loadProfiles();
  } catch (err) {
    console.warn('Auth verification offline:', err);
    // Graceful fallback if token exists
    if (stored.userProfile) {
      showLoggedIn({
        token,
        apiBase,
        user: stored.userProfile,
        subscription: { isValid: true, status: 'trial', daysRemaining: 7, isTrial: true }
      });
      await loadProfiles();
    } else {
      showLoggedOut();
    }
  }
}

function showLoggedOut() {
  authContainer.style.display = 'block';
  mainContainer.style.display = 'none';
  subBadge.textContent = 'Not Logged In';
  subBadge.className = 'badge badge-expired';
  hideAlert();
}

function showLoggedIn(auth) {
  authContainer.style.display = 'none';
  mainContainer.style.display = 'block';

  document.getElementById('user-display-email').textContent = auth.user.email;

  // Subscription badge
  const sub = auth.subscription;
  if (!sub.isValid) {
    subBadge.textContent = 'Expired';
    subBadge.className = 'badge badge-expired';
    showAlert(sub.message || 'Trial/Subscription expired. Please upgrade.', 'danger');
  } else if (sub.isTrial) {
    subBadge.textContent = `Trial: ${sub.daysRemaining}d Left`;
    subBadge.className = 'badge badge-trial';
    showAlert(`🎉 7-Day Free Trial Active (${sub.daysRemaining} days remaining)`, 'warning');
  } else {
    subBadge.textContent = 'Pro Active';
    subBadge.className = 'badge badge-active';
    hideAlert();
  }
}

async function checkActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) {
      updateTabNotice(false, 'Unable to inspect current tab.');
      return;
    }

    currentTabInfo = {
      id: tab.id,
      url: tab.url,
      isMeesho: tab.url.includes('supplier.meesho.com')
    };

    if (currentTabInfo.isMeesho) {
      tabStatusIcon.textContent = '🟢';
      tabStatusText.textContent = 'Active on Meesho Supplier Panel';
      tabNotice.style.background = '#f0fdf4';
      tabNotice.style.borderColor = '#bbf7d0';
    } else {
      tabStatusIcon.textContent = '🟡';
      tabStatusText.innerHTML = 'Not on Meesho. <a href="https://supplier.meesho.com" target="_blank" style="color:#e11d48; font-weight:600;">Open Meesho Panel ↗</a>';
      tabNotice.style.background = '#fefce8';
      tabNotice.style.borderColor = '#fef08a';
    }
  } catch (e) {
    console.error('Tab check error:', e);
  }
}

function updateTabNotice(isOk, text) {
  tabStatusIcon.textContent = isOk ? '🟢' : '🟡';
  tabStatusText.textContent = text;
}

// Authentication Actions
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const apiBase = DEFAULT_API_BASE;

  try {
    const res = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (!data.success) {
      showAlert(data.message || 'Login failed', 'danger');
      return;
    }

    await setStored({
      authToken: data.token,
      apiBaseUrl: apiBase,
      userProfile: data.user
    });

    checkAuthStatus();
  } catch (err) {
    showAlert('Failed to connect to backend server', 'danger');
  }
}

async function handleSignup(e) {
  e.preventDefault();
  const full_name = document.getElementById('signup-name').value;
  const email = document.getElementById('signup-email').value;
  const phone = document.getElementById('signup-phone').value;
  const password = document.getElementById('signup-password').value;
  const apiBase = DEFAULT_API_BASE;

  try {
    const res = await fetch(`${apiBase}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name, email, phone, password })
    });
    const data = await res.json();

    if (!data.success) {
      showAlert(data.message || 'Signup failed', 'danger');
      return;
    }

    await setStored({
      authToken: data.token,
      apiBaseUrl: apiBase,
      userProfile: data.user
    });

    showAlert(`Welcome! Your 7-day free trial has started.`, 'success');
    checkAuthStatus();
  } catch (err) {
    showAlert('Failed to connect to backend server', 'danger');
  }
}

async function handleLogout() {
  await chrome.storage.local.remove(['authToken', 'userProfile']);
  currentAuth = null;
  currentProfiles = [];
  selectedProfile = null;
  showLoggedOut();
}

// Profiles Management
async function loadProfiles() {
  if (!currentAuth?.token) return;

  try {
    const res = await fetch(`${currentAuth.apiBase}/profiles`, {
      headers: { 'Authorization': `Bearer ${currentAuth.token}` }
    });
    const data = await res.json();

    if (data.success) {
      currentProfiles = data.profiles;
      renderProfileSelect(currentProfiles);
    }
  } catch (e) {
    console.error('Failed to load profiles:', e);
  }
}

function renderProfileSelect(profiles) {
  const select = document.getElementById('profile-select');
  const countBadge = document.getElementById('profile-count-badge');
  select.innerHTML = '';
  countBadge.textContent = `${profiles.length} profiles`;

  if (profiles.length === 0) {
    select.innerHTML = '<option value="">No profiles yet (Create one)</option>';
    renderProfilePreview(null);
    return;
  }

  // Group by category
  const categories = {};
  profiles.forEach(p => {
    if (!categories[p.category_name]) categories[p.category_name] = [];
    categories[p.category_name].push(p);
  });

  for (const cat of Object.keys(categories)) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = cat;
    categories[cat].forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.profile_name;
      optgroup.appendChild(opt);
    });
    select.appendChild(optgroup);
  }

  // Select first profile or previously selected
  if (!selectedProfile || !profiles.some(p => p.id === selectedProfile.id)) {
    selectedProfile = profiles[0];
  }
  select.value = selectedProfile.id;
  renderProfilePreview(selectedProfile);
}

function renderProfilePreview(profile) {
  if (!profile || !profile.form_data) {
    document.getElementById('prev-cat').textContent = '-';
    document.getElementById('prev-price').textContent = '-';
    document.getElementById('prev-gst').textContent = '-';
    document.getElementById('prev-attr').textContent = '-';
    return;
  }

  const fd = profile.form_data;
  document.getElementById('prev-cat').textContent = `${profile.category_name} (${profile.sub_category || 'General'})`;
  document.getElementById('prev-price').textContent = `Meesho: ₹${fd.meesho_price || '-'} | MRP: ₹${fd.mrp || '-'}`;
  document.getElementById('prev-gst').textContent = `GST: ${fd.gst_percentage || '-'}% | HSN: ${fd.hsn_code || '-'}`;
  document.getElementById('prev-attr').textContent = `Brand: ${fd.brand || 'Generic'} | ${fd.fabric || fd.material || 'Standard'}`;
}

// 1-Click Auto Fill
async function handleRunAutoFill() {
  if (!currentAuth?.subscription?.isValid) {
    showAlert('Trial or subscription has expired. Please upgrade your plan.', 'danger');
    return;
  }

  if (!selectedProfile) {
    showAlert('Please select a category profile first', 'warning');
    return;
  }

  if (!currentTabInfo?.isMeesho) {
    showAlert('Please switch to a Meesho Supplier Panel tab before running', 'warning');
    return;
  }

  const runBtn = document.getElementById('run-autofill-btn');
  runBtn.disabled = true;
  runBtn.innerHTML = `<span>⏳ Auto-Filling Form...</span>`;

  try {
    const response = await chrome.tabs.sendMessage(currentTabInfo.id, {
      action: 'RUN_MEESHO_AUTOFILL',
      profile: selectedProfile
    });

    if (response && response.success) {
      showAlert(`✔ Successfully filled ${response.filledCount} fields!`, 'success');
      // Log to backend
      fetch(`${currentAuth.apiBase}/logs`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${currentAuth.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          profile_id: selectedProfile.id,
          category_name: selectedProfile.category_name,
          fields_filled_count: response.filledCount,
          status: 'success',
          details: response.report || {}
        })
      });
    } else {
      showAlert(response?.message || 'Could not auto-fill. Is the listing page open?', 'danger');
    }
  } catch (err) {
    showAlert('Could not communicate with Meesho page. Make sure you are on a product listing page and reload if needed.', 'danger');
  } finally {
    runBtn.disabled = false;
    runBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      <span>1-Click Auto Fill Meesho Form</span>
    `;
  }
}

// Scan Page
async function handleScanPage() {
  if (!currentTabInfo?.isMeesho) {
    showAlert('Please open a Meesho product listing page to scan form fields', 'warning');
    return;
  }

  const scanBtn = document.getElementById('scan-page-btn');
  scanBtn.disabled = true;
  scanBtn.textContent = 'Scanning fields...';

  try {
    const response = await chrome.tabs.sendMessage(currentTabInfo.id, {
      action: 'SCAN_PAGE_FIELDS'
    });

    if (response && response.success && response.scannedData) {
      showAlert(`Scanned ${response.fieldsCount} fields from Meesho page!`, 'success');
      // Open modal prefilled with scanned data
      openProfileModal({
        profile_name: `Scanned - ${new Date().toLocaleDateString()}`,
        category_name: response.scannedData.category_name || 'Clothing',
        sub_category: response.scannedData.sub_category || '',
        form_data: response.scannedData
      });
    } else {
      showAlert('No input fields detected on current page.', 'warning');
    }
  } catch (err) {
    showAlert('Failed to scan page. Ensure listing page is loaded.', 'danger');
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = '🔍 Scan Current Page Form Fields';
  }
}

// Profile Modal & CRUD
function openProfileModal(profile = null) {
  const modal = document.getElementById('profile-modal');
  const title = document.getElementById('modal-title');
  const idInput = document.getElementById('edit-profile-id');

  if (profile && profile.id) {
    title.textContent = 'Edit Category Profile';
    idInput.value = profile.id;
    document.getElementById('prof-name').value = profile.profile_name || '';
    document.getElementById('prof-cat').value = profile.category_name || 'Clothing';
    document.getElementById('prof-subcat').value = profile.sub_category || '';

    const fd = profile.form_data || {};
    document.getElementById('prof-title').value = fd.product_name || '';
    document.getElementById('prof-desc').value = fd.description || '';
    document.getElementById('prof-price').value = fd.meesho_price || '';
    document.getElementById('prof-mrp').value = fd.mrp || '';
    document.getElementById('prof-return-price').value = fd.wrong_defective_return_price || '';
    document.getElementById('prof-inventory').value = fd.inventory || '';
    document.getElementById('prof-gst').value = fd.gst_percentage || '5';
    document.getElementById('prof-hsn').value = fd.hsn_code || '';
    document.getElementById('prof-brand').value = fd.brand || 'Generic';
    document.getElementById('prof-weight').value = fd.weight_grams || '';
    document.getElementById('prof-len').value = fd.package_length || '';
    document.getElementById('prof-wid').value = fd.package_width || '';
    document.getElementById('prof-ht').value = fd.package_height || '';
    document.getElementById('prof-origin').value = fd.country_of_origin || 'India';
    document.getElementById('prof-manufacturer').value = fd.manufacturer_details || '';
    document.getElementById('prof-packer').value = fd.packer_details || '';
    document.getElementById('prof-extra-json').value = fd.extra_attributes ? JSON.stringify(fd.extra_attributes) : '';
  } else {
    // New profile or scanned prefill
    title.textContent = 'Create Category Profile';
    idInput.value = '';
    const fd = profile?.form_data || {};
    document.getElementById('prof-name').value = profile?.profile_name || '';
    document.getElementById('prof-cat').value = profile?.category_name || 'Clothing';
    document.getElementById('prof-subcat').value = profile?.sub_category || '';
    document.getElementById('prof-title').value = fd.product_name || '';
    document.getElementById('prof-desc').value = fd.description || '';
    document.getElementById('prof-price').value = fd.meesho_price || '499';
    document.getElementById('prof-mrp').value = fd.mrp || '1299';
    document.getElementById('prof-return-price').value = fd.wrong_defective_return_price || '469';
    document.getElementById('prof-inventory').value = fd.inventory || '100';
    document.getElementById('prof-gst').value = fd.gst_percentage || '5';
    document.getElementById('prof-hsn').value = fd.hsn_code || '';
    document.getElementById('prof-brand').value = fd.brand || 'Generic';
    document.getElementById('prof-weight').value = fd.weight_grams || '300';
    document.getElementById('prof-len').value = fd.package_length || '25';
    document.getElementById('prof-wid').value = fd.package_width || '20';
    document.getElementById('prof-ht').value = fd.package_height || '4';
    document.getElementById('prof-origin').value = fd.country_of_origin || 'India';
    document.getElementById('prof-manufacturer').value = fd.manufacturer_details || '';
    document.getElementById('prof-packer').value = fd.packer_details || '';
    document.getElementById('prof-extra-json').value = '';
  }

  modal.style.display = 'flex';
}

function closeProfileModal() {
  document.getElementById('profile-modal').style.display = 'none';
}

async function handleSaveProfile() {
  const id = document.getElementById('edit-profile-id').value;
  const profile_name = document.getElementById('prof-name').value.trim();
  const category_name = document.getElementById('prof-cat').value;
  const sub_category = document.getElementById('prof-subcat').value.trim();

  if (!profile_name) {
    alert('Please enter a profile name');
    return;
  }

  let extraAttrs = {};
  try {
    const rawExtra = document.getElementById('prof-extra-json').value.trim();
    if (rawExtra) extraAttrs = JSON.parse(rawExtra);
  } catch (e) {
    extraAttrs = { notes: document.getElementById('prof-extra-json').value.trim() };
  }

  const form_data = {
    product_name: document.getElementById('prof-title').value.trim(),
    description: document.getElementById('prof-desc').value.trim(),
    meesho_price: document.getElementById('prof-price').value.trim(),
    mrp: document.getElementById('prof-mrp').value.trim(),
    wrong_defective_return_price: document.getElementById('prof-return-price').value.trim(),
    inventory: document.getElementById('prof-inventory').value.trim(),
    gst_percentage: document.getElementById('prof-gst').value,
    hsn_code: document.getElementById('prof-hsn').value.trim(),
    brand: document.getElementById('prof-brand').value.trim(),
    weight_grams: document.getElementById('prof-weight').value.trim(),
    package_length: document.getElementById('prof-len').value.trim(),
    package_width: document.getElementById('prof-wid').value.trim(),
    package_height: document.getElementById('prof-ht').value.trim(),
    country_of_origin: document.getElementById('prof-origin').value.trim(),
    manufacturer_details: document.getElementById('prof-manufacturer').value.trim(),
    packer_details: document.getElementById('prof-packer').value.trim(),
    extra_attributes: extraAttrs
  };

  const payload = {
    profile_name,
    category_name,
    sub_category,
    form_data
  };

  try {
    const url = id ? `${currentAuth.apiBase}/profiles/${id}` : `${currentAuth.apiBase}/profiles`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Authorization': `Bearer ${currentAuth.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!data.success) {
      alert(data.message || 'Failed to save profile');
      return;
    }

    closeProfileModal();
    showAlert(`Profile saved successfully!`, 'success');
    await loadProfiles();
  } catch (e) {
    alert('Failed to connect to server');
  }
}

async function handleDuplicateProfile() {
  if (!selectedProfile) {
    showAlert('Select a profile to duplicate', 'warning');
    return;
  }

  try {
    const res = await fetch(`${currentAuth.apiBase}/profiles/${selectedProfile.id}/duplicate`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${currentAuth.token}` }
    });
    const data = await res.json();
    if (data.success) {
      showAlert('Profile duplicated successfully', 'success');
      await loadProfiles();
    }
  } catch (e) {
    showAlert('Failed to duplicate profile', 'danger');
  }
}

async function handleDeleteProfile() {
  if (!selectedProfile) {
    showAlert('Select a profile to delete', 'warning');
    return;
  }

  if (!confirm(`Delete profile "${selectedProfile.profile_name}"?`)) return;

  try {
    const res = await fetch(`${currentAuth.apiBase}/profiles/${selectedProfile.id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${currentAuth.token}` }
    });
    const data = await res.json();
    if (data.success) {
      showAlert('Profile deleted successfully', 'success');
      selectedProfile = null;
      await loadProfiles();
    }
  } catch (e) {
    showAlert('Failed to delete profile', 'danger');
  }
}

// JSON Import & Export
async function handleExportJson() {
  if (!currentAuth?.token) return;

  try {
    const res = await fetch(`${currentAuth.apiBase}/profiles/export/json`, {
      headers: { 'Authorization': `Bearer ${currentAuth.token}` }
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meesho_profiles_export_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showAlert('Profiles exported to JSON successfully!', 'success');
  } catch (e) {
    showAlert('Failed to export profiles', 'danger');
  }
}

async function handleImportJson(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (evt) => {
    try {
      const parsed = JSON.parse(evt.target.result);
      const profiles = Array.isArray(parsed) ? parsed : (parsed.profiles || []);

      const res = await fetch(`${currentAuth.apiBase}/profiles/import/json`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${currentAuth.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ profiles })
      });

      const data = await res.json();
      if (data.success) {
        showAlert(data.message, 'success');
        await loadProfiles();
      } else {
        showAlert(data.message || 'Import failed', 'danger');
      }
    } catch (err) {
      showAlert('Invalid JSON file format', 'danger');
    }
  };
  reader.readAsText(file);
}

// UI Alert Helper
function showAlert(text, type = 'warning') {
  alertBanner.textContent = text;
  alertBanner.className = `alert-banner alert-${type}`;
  alertBanner.style.display = 'block';
}

function hideAlert() {
  alertBanner.style.display = 'none';
}
