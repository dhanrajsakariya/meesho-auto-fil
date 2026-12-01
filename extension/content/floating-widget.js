// Meesho Auto-Lister Pro - Reference-Matched Right-Side Drawer & Automation Controller
(function () {
  if (document.getElementById('meesho-autofill-widget')) return;

  const DEFAULT_API_BASE = 'http://localhost:5000/api';

  let isDrawerOpen = false;
  let drawerView = 'login'; // 'login' | 'signup' | 'workspace' | 'editor'
  let authState = {
    token: null,
    apiBase: DEFAULT_API_BASE,
    user: null,
    subscription: null
  };
  let cachedProfiles = [];
  let activeProfile = null;
  let editingProfile = null;
  let scanStatusText = '';
  let isSizePopoverOpen = false;
  let copyPriceToAllSizes = true;
  let alertMessage = null; // { text, type }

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

  const widgetContainer = document.createElement('div');
  widgetContainer.id = 'meesho-autofill-widget';
  document.body.appendChild(widgetContainer);

  // Initialize state from chrome.storage.local (or localStorage fallback for standalone simulator)
  initWidget();

  // Listen to runtime messages from extension popup or background
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'RUN_MEESHO_AUTOFILL') {
        const profileToRun = request.profile || activeProfile;
        if (!profileToRun) {
          sendResponse({ success: false, message: 'No profile selected' });
          return false;
        }
        runAutomation(profileToRun).then(sendResponse);
        return true;
      }

      if (request.action === 'SCAN_PAGE_FIELDS') {
        window.MeeshoScanner.scanPageFields({ fetchDropdownOptions: true })
          .then(scan => {
            sendResponse({
              success: true,
              fieldsCount: scan.fieldsCount,
              schemaCount: scan.schemaCount,
              capturedCount: scan.capturedCount,
              scannedData: scan.rawData
            });
          })
          .catch(err => {
            sendResponse({ success: false, message: err.message });
          });
        return true;
      }
    });
  }

  // Storage helpers (works both inside Chrome Extension and in standalone browser test simulator)
  function getStorage(keys) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(keys, resolve);
      } else {
        const out = {};
        keys.forEach(k => {
          const v = localStorage.getItem('maw_' + k);
          if (v) {
            try { out[k] = JSON.parse(v); } catch (e) { out[k] = v; }
          }
        });
        resolve(out);
      }
    });
  }

  function setStorage(data) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(data, resolve);
      } else {
        Object.entries(data).forEach(([k, v]) => {
          localStorage.setItem('maw_' + k, typeof v === 'string' ? v : JSON.stringify(v));
        });
        resolve();
      }
    });
  }

  function removeStorage(keys) {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.remove(keys, resolve);
      } else {
        keys.forEach(k => localStorage.removeItem('maw_' + k));
        resolve();
      }
    });
  }

  async function initWidget() {
    const stored = await getStorage(['authToken', 'apiBaseUrl', 'userProfile']);
    authState.token = stored.authToken || null;
    authState.apiBase = stored.apiBaseUrl || DEFAULT_API_BASE;
    authState.user = stored.userProfile || null;

    if (authState.token) {
      await verifyAuthAndLoad();
    } else {
      drawerView = 'login';
      render();
    }
  }

  async function verifyAuthAndLoad() {
    try {
      const res = await fetch(`${authState.apiBase}/auth/me`, {
        headers: { 'Authorization': `Bearer ${authState.token}` }
      });
      const data = await res.json();
      if (data.success) {
        authState.user = data.user;
        authState.subscription = data.subscription;
        await setStorage({ userProfile: data.user });
        drawerView = 'workspace';
        await loadProfiles();
      } else {
        await removeStorage(['authToken', 'userProfile']);
        authState.token = null;
        drawerView = 'login';
      }
    } catch (e) {
      if (authState.user) {
        drawerView = 'workspace';
      } else {
        drawerView = 'login';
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
        cachedProfiles = data.profiles || [];
        if (!activeProfile || !cachedProfiles.some(p => p.id === activeProfile.id)) {
          activeProfile = cachedProfiles[0] || null;
        } else {
          activeProfile = cachedProfiles.find(p => p.id === activeProfile.id);
        }
      }
    } catch (e) {
      console.warn('Meesho Auto-Lister: Could not load profiles:', e);
    }
  }

  function setAlert(text, type = 'info') {
    alertMessage = { text, type };
    render();
  }

  function clearAlert() {
    alertMessage = null;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function render() {
    if (!isDrawerOpen) {
      widgetContainer.innerHTML = `
        <button class="maw-pill-btn" id="maw-open-drawer-btn" title="Open Meesho Catalog Autofill">
          <span class="maw-pill-plus">+</span>
          <span>Autofill Tool</span>
        </button>
      `;
      widgetContainer.querySelector('#maw-open-drawer-btn').addEventListener('click', () => {
        isDrawerOpen = true;
        render();
      });
      return;
    }

    const alertHtml = alertMessage
      ? `<div class="maw-alert maw-alert-${alertMessage.type}">${escapeHtml(alertMessage.text)}</div>`
      : '';

    let bodyHtml = '';
    let footerHtml = '';

    if (drawerView === 'login') {
      bodyHtml = `
        <h2 class="maw-auth-heading">Welcome Back</h2>
        ${alertHtml}
        <form id="maw-login-form">
          <div class="maw-form-group">
            <label class="maw-label-upper">EMAIL ADDRESS</label>
            <input type="email" id="maw-login-email" class="maw-input" placeholder="name@example.com" required>
          </div>
          <div class="maw-form-group">
            <label class="maw-label-upper">PASSWORD</label>
            <input type="password" id="maw-login-password" class="maw-input" placeholder="••••••••" required>
          </div>
          <button type="submit" class="maw-btn-primary" id="maw-login-submit">Sign In</button>
        </form>
        <div class="maw-auth-switch">
          Don't have an account? <a id="maw-goto-signup">Sign Up</a>
        </div>
      `;
    } else if (drawerView === 'signup') {
      bodyHtml = `
        <h2 class="maw-auth-heading">Create Account</h2>
        ${alertHtml}
        <form id="maw-signup-form">
          <div class="maw-form-group">
            <label class="maw-label-upper">FULL NAME</label>
            <input type="text" id="maw-signup-name" class="maw-input" placeholder="John Doe" required>
          </div>
          <div class="maw-form-group">
            <label class="maw-label-upper">EMAIL ADDRESS</label>
            <input type="email" id="maw-signup-email" class="maw-input" placeholder="name@example.com" required>
          </div>
          <div class="maw-form-group">
            <label class="maw-label-upper">MOBILE NUMBER</label>
            <input type="tel" id="maw-signup-phone" class="maw-input" placeholder="8888000198" required>
          </div>
          <div class="maw-form-group">
            <label class="maw-label-upper">PASSWORD</label>
            <input type="password" id="maw-signup-password" class="maw-input" placeholder="••••••••" required>
          </div>
          <button type="submit" class="maw-btn-primary" id="maw-signup-submit">Create Account</button>
        </form>
        <div class="maw-auth-switch">
          Already have an account? <a id="maw-goto-login">Sign In</a>
        </div>
      `;
    } else if (drawerView === 'workspace') {
      const sub = authState.subscription || { isValid: true, isTrial: true, daysRemaining: 7 };
      const expiryRaw = sub.isTrial ? sub.trialEndsAt : sub.expiresAt;
      const expiryFormatted = expiryRaw ? new Date(expiryRaw).toISOString().split('T')[0] : 'N/A';

      const statusText = sub.isValid
        ? (sub.isTrial ? `Active (7-Day Trial • ${sub.daysRemaining}d left)` : `Active`)
        : 'Expired';
      const statusClass = sub.isValid ? 'maw-sub-active' : 'maw-sub-expired';

      const profileOptions = [
        `<option value="">Select a profile...</option>`,
        ...cachedProfiles.map(p => `<option value="${p.id}" ${activeProfile && activeProfile.id === p.id ? 'selected' : ''}>${escapeHtml(p.profile_name)}</option>`)
      ].join('');

      const selectedActionsHtml = activeProfile ? `
        <button class="maw-btn-primary" id="maw-execute-btn" style="margin-top:10px;">⚡ Run Auto Fill</button>
        <div class="maw-progress-bar" id="maw-progress-bar"><div class="maw-progress-fill" id="maw-progress-fill"></div></div>
        <div class="maw-status-text" id="maw-status-text">Ready to fill "${escapeHtml(activeProfile.profile_name)}"</div>
        <div class="maw-action-grid" style="grid-template-columns: repeat(3, 1fr); margin-bottom:0;">
          <button class="maw-mini-btn" id="maw-edit-prof-btn">✏️ Edit</button>
          <button class="maw-mini-btn" id="maw-dup-prof-btn">📄 Copy</button>
          <button class="maw-mini-btn" id="maw-del-prof-btn" style="color:#ef4444;">🗑️ Del</button>
        </div>
      ` : '';

      bodyHtml = `
        ${alertHtml}

        <!-- TOP CARD: Profile Creation, Selection, Import/Export -->
        <div class="maw-card">
          <button class="maw-btn-primary" id="maw-create-profile-btn" style="margin-top:0; margin-bottom:14px;">
            <span style="font-size:12px;">◉</span> Create Profile
          </button>

          <div class="maw-form-group" style="margin-bottom:0;">
            <label class="maw-label-upper">CHOOSE PROFILE</label>
            <select class="maw-input" id="maw-profile-select">${profileOptions}</select>
          </div>

          ${selectedActionsHtml}

          <div class="maw-divider"></div>

          <div class="maw-io-grid" style="margin-bottom:0;">
            <label class="maw-btn-secondary" style="background:#ffffff; font-size:13px; padding:9px; margin:0; cursor:pointer;">
              📥 Import
              <input type="file" id="maw-import-input" accept=".json" style="display:none;">
            </label>
            <button class="maw-btn-secondary" id="maw-export-btn" style="background:#ffffff; font-size:13px; padding:9px;">
              📤 Export
            </button>
          </div>
        </div>

        <!-- MIDDLE CARD: User Details & Subscription Status -->
        <div class="maw-card">
          <div class="maw-info-item">
            <div class="maw-label-upper" style="margin-bottom:2px;">NAME</div>
            <div class="maw-info-val">${escapeHtml(authState.user?.fullName || '-')}</div>
          </div>
          <div class="maw-info-item">
            <div class="maw-label-upper" style="margin-bottom:2px;">EMAIL ADDRESS</div>
            <div class="maw-info-val">${escapeHtml(authState.user?.email || '-')}</div>
          </div>
          <div class="maw-info-item">
            <div class="maw-label-upper" style="margin-bottom:2px;">MOBILE NUMBER</div>
            <div class="maw-info-val">${escapeHtml(authState.user?.phone || '-')}</div>
          </div>
          <div class="maw-info-item">
            <div class="maw-label-upper" style="margin-bottom:2px;">SUBSCRIPTION STATUS</div>
            <div class="${statusClass}">${statusText}</div>
            <div class="maw-sub-expiry">Expires on: ${expiryFormatted}</div>
          </div>
        </div>

        <!-- LOGOUT BUTTON -->
        <button class="maw-logout-outline" id="maw-logout-btn">Logout</button>

        <!-- NEED HELP SECTION -->
        <div class="maw-help-section">
          <div class="maw-label-upper" style="margin-bottom:6px;">NEED HELP?</div>
          <div class="maw-help-btns">
            <a href="tel:+919876543210" class="maw-phone-btn">📱 +91 98765 43210</a>
            <a href="https://wa.me/919876543210" target="_blank" class="maw-whatsapp-btn">💬 WhatsApp</a>
          </div>
          <div style="margin-top:10px;">
            <a href="http://localhost:5000/admin" target="_blank" class="maw-link-btn" style="text-decoration:none; font-size:11px; color:#64748b;">Open Admin Dashboard ↗</a>
          </div>
        </div>
      `;
    } else if (drawerView === 'editor') {
      const fd = editingProfile?.form_data || {};
      const customFields = fd.custom_fields || {};
      const selectedSizes = Array.isArray(fd.selected_sizes) ? fd.selected_sizes : [];
      const sizeRows = fd.size_rows || {};
      const schema = Array.isArray(fd.fields_schema) ? fd.fields_schema : [];
      const hasScannedFields = schema.length > 0;

      const DUPLICATE_SIZE_ROW_FIELDS = new Set([
        'meesho_price',
        'only_wrong_return_price',
        'product_mrp',
        'inventory',
        'supplier_sku_id',
        'checkbox'
      ]);

      const sections = {};
      schema.forEach(f => {
        const lblLower = (f.label || '').toLowerCase().trim();
        if (DUPLICATE_SIZE_ROW_FIELDS.has(lblLower)) return;
        const sec = f.section || 'PRODUCT DETAILS';
        if (!sections[sec]) sections[sec] = [];
        sections[sec].push(f);
      });

      const buildSizeTableHtml = () => {
        if (selectedSizes.length === 0) return '';
        const rowsHtml = selectedSizes.map((sz, rIdx) => {
          const rowVals = sizeRows[sz] || {};
          return `
            <div class="maw-size-grid-row" data-size-row="${escapeHtml(sz)}">
              <div class="maw-size-row-label">${escapeHtml(sz)}</div>
              <input type="text" class="maw-size-cell-input maw-sz-input" data-size="${escapeHtml(sz)}" data-col="meesho_price" data-row-idx="${rIdx}" value="${escapeHtml(rowVals.meesho_price || '')}" placeholder="—">
              <input type="text" class="maw-size-cell-input maw-sz-input" data-size="${escapeHtml(sz)}" data-col="wrong_price" data-row-idx="${rIdx}" value="${escapeHtml(rowVals.wrong_price || '')}" placeholder="—">
              <input type="text" class="maw-size-cell-input maw-sz-input" data-size="${escapeHtml(sz)}" data-col="mrp" data-row-idx="${rIdx}" value="${escapeHtml(rowVals.mrp || '')}" placeholder="—">
              <input type="text" class="maw-size-cell-input maw-sz-input" data-size="${escapeHtml(sz)}" data-col="inventory" data-row-idx="${rIdx}" value="${escapeHtml(rowVals.inventory || '')}" placeholder="—">
              <input type="text" class="maw-size-cell-input maw-sz-input" data-size="${escapeHtml(sz)}" data-col="sku_id" data-row-idx="${rIdx}" value="${escapeHtml(rowVals.sku_id || '')}" placeholder="—">
            </div>
          `;
        }).join('');

        return `
          <div class="maw-size-table-block" id="maw-size-table-section">
            <div class="maw-size-table-title">SIZE TABLE <span>— per row</span></div>
            <label class="maw-copy-sizes-row">
              <input type="checkbox" id="maw-copy-all-sizes-cb" ${copyPriceToAllSizes ? 'checked' : ''}>
              <span>Copy price details to all sizes</span>
            </label>
            <div class="maw-size-grid-header">
              <div></div>
              <div class="maw-size-col-head">Meesho Price</div>
              <div class="maw-size-col-head">Wrong / Defective Return Discount(₹)</div>
              <div class="maw-size-col-head">MRP</div>
              <div class="maw-size-col-head">Inventory</div>
              <div class="maw-size-col-head">SKU ID (optional)</div>
            </div>
            ${rowsHtml}
          </div>
        `;
      };

      let fieldsHtml = '';
      for (const [sectionName, fields] of Object.entries(sections)) {
        fieldsHtml += `<div class="maw-section-label">${escapeHtml(sectionName)}</div>`;
        fields.forEach(f => {
          const val = (customFields[f.label] !== undefined && customFields[f.label] !== '')
            ? customFields[f.label]
            : ((f.matchedKey && fd[f.matchedKey] !== undefined) ? fd[f.matchedKey] : '');

          const isSizeField = f.fieldType === 'size-multiselect' || f.label.toLowerCase() === 'size';

          if (isSizeField) {
            const sizeOpts = (f.options && f.options.length > 0)
              ? f.options
              : [{ value: 'Free Size', label: 'Free Size' }];

            fieldsHtml += `
              <div class="maw-section-label">SIZE SELECTION</div>
              <div class="maw-field-row" style="align-items:start;">
                <label class="maw-field-label" style="padding-top:2px;">Available Sizes</label>
                <div class="maw-avail-sizes-wrap">
                  ${sizeOpts.map(o => `
                    <label class="maw-avail-size-cb-label">
                      <input type="checkbox" class="maw-size-opt-cb" value="${escapeHtml(o.value)}" ${selectedSizes.includes(o.value) ? 'checked' : ''}>
                      <span>${escapeHtml(o.label)}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
              ${buildSizeTableHtml()}
            `;
            return;
          }

          const isDescriptionField = f.fieldType === 'textarea' || f.matchedKey === 'description' || (f.label || '').toLowerCase().includes('description');
          let inputControl = '';
          if (isDescriptionField) {
            const rowsCount = (f.matchedKey === 'description' || (f.label || '').toLowerCase().includes('description')) ? 4 : 2;
            inputControl = `<textarea class="maw-field-input maw-textarea-input maw-dynamic-val" data-label="${escapeHtml(f.label)}" data-key="${escapeHtml(f.matchedKey || '')}" rows="${rowsCount}" placeholder="${escapeHtml(f.placeholder || '')}">${escapeHtml(val)}</textarea>`;
          } else if ((f.fieldType === 'select' || f.fieldType === 'searchable-dropdown') && f.options && f.options.length > 0) {
            const optsHtml = [`<option value="">Select...</option>`]
              .concat(f.options.map(o => `<option value="${escapeHtml(o.value)}" ${String(val) === String(o.value) || String(val) === String(o.label) ? 'selected' : ''}>${escapeHtml(o.label)}</option>`))
              .join('');
            inputControl = `<select class="maw-field-input maw-dynamic-val" data-label="${escapeHtml(f.label)}" data-key="${escapeHtml(f.matchedKey || '')}">${optsHtml}</select>`;
          } else if (f.fieldType === 'checkbox' || f.fieldType === 'radio') {
            inputControl = `<input type="checkbox" class="maw-dynamic-val" data-label="${escapeHtml(f.label)}" data-key="${escapeHtml(f.matchedKey || '')}" ${val === true || val === 'true' ? 'checked' : ''}>`;
          } else {
            const inputType = f.fieldType === 'number' ? 'number' : 'text';
            inputControl = `<input type="${inputType}" class="maw-field-input maw-dynamic-val" data-label="${escapeHtml(f.label)}" data-key="${escapeHtml(f.matchedKey || '')}" value="${escapeHtml(val)}" placeholder="${escapeHtml(f.placeholder || '')}">`;
          }

          fieldsHtml += `
            <div class="maw-field-row">
              <label class="maw-field-label">${escapeHtml(f.label)}</label>
              <div>${inputControl}</div>
            </div>
          `;
        });
      }

      const step2Html = hasScannedFields ? `
        <!-- STEP 2: FILL VALUES -->
        <div class="maw-step2-bar">STEP 2 — FILL VALUES</div>
        <div class="maw-step2-body">
          ${fieldsHtml}
        </div>

        <button type="button" class="maw-save-btn" id="maw-save-profile-btn">💾 Save Profile</button>
      ` : `
        <div style="text-align:center; padding:18px 12px; color:#64748b; font-size:12px; background:#ffffff; border:1px dashed #cbd5e1; border-radius:8px;">
          Click <strong>SCAN MEESHO FORM FIELDS</strong> above to detect the fields on this Meesho listing page.
        </div>
      `;

      bodyHtml = `
        <div class="maw-edit-topbar">
          <button class="maw-back-btn" id="maw-cancel-edit-btn">←</button>
          <span>Editing: <strong>${escapeHtml(editingProfile?.profile_name || '')}</strong></span>
        </div>

        ${alertHtml}

        <!-- STEP 1: SCAN FORM -->
        <div class="maw-step-box">
          <div class="maw-step-title">${hasScannedFields ? 'STEP 1 — SCAN FORM (OPTIONAL)' : 'STEP 1 — SCAN MEESHO FORM'}</div>
          <button type="button" class="maw-scan-btn" id="maw-scan-meesho-btn">🔍 SCAN MEESHO FORM FIELDS</button>
          <div class="maw-scan-hint">AUTO RESET BELOW DATA</div>
          ${scanStatusText ? `<div class="maw-scan-status">${escapeHtml(scanStatusText)}</div>` : ''}
        </div>

        ${step2Html}
      `;
    }

    const bodyClass = (drawerView === 'login' || drawerView === 'signup') ? 'maw-body maw-body-auth' : 'maw-body';

    widgetContainer.innerHTML = `
      <div class="maw-drawer">
        <div class="maw-header">
          <div class="maw-header-left">
            <div class="maw-header-icon">M</div>
            <div class="maw-header-title">Meesho Catalog Autofill</div>
          </div>
          <button class="maw-close-btn" id="maw-close-drawer-btn" title="Close">✕</button>
        </div>
        <div class="${bodyClass}">${bodyHtml}</div>
        ${footerHtml}
      </div>
    `;

    attachDrawerListeners();
  }

  function attachDrawerListeners() {
    widgetContainer.querySelector('#maw-close-drawer-btn')?.addEventListener('click', () => {
      isDrawerOpen = false;
      render();
    });

    if (drawerView === 'login') {
      widgetContainer.querySelector('#maw-goto-signup')?.addEventListener('click', () => {
        clearAlert();
        drawerView = 'signup';
        render();
      });

      widgetContainer.querySelector('#maw-login-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAlert();
        const email = widgetContainer.querySelector('#maw-login-email').value.trim();
        const password = widgetContainer.querySelector('#maw-login-password').value;
        const btn = widgetContainer.querySelector('#maw-login-submit');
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
            setAlert(data.message || 'Login failed', 'error');
            return;
          }
          authState.token = data.token;
          authState.user = data.user;
          authState.subscription = data.subscription;
          await setStorage({ authToken: data.token, userProfile: data.user });
          await loadProfiles();
          drawerView = 'workspace';
          render();
        } catch (err) {
          setAlert('Cannot connect to backend server on localhost:5000', 'error');
        }
      });
    }

    if (drawerView === 'signup') {
      widgetContainer.querySelector('#maw-goto-login')?.addEventListener('click', () => {
        clearAlert();
        drawerView = 'login';
        render();
      });

      widgetContainer.querySelector('#maw-signup-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAlert();
        const full_name = widgetContainer.querySelector('#maw-signup-name').value.trim();
        const email = widgetContainer.querySelector('#maw-signup-email').value.trim();
        const phone = widgetContainer.querySelector('#maw-signup-phone').value.trim();
        const password = widgetContainer.querySelector('#maw-signup-password').value;
        const btn = widgetContainer.querySelector('#maw-signup-submit');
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
            setAlert(data.message || 'Sign up failed', 'error');
            return;
          }
          authState.token = data.token;
          authState.user = data.user;
          authState.subscription = data.subscription;
          await setStorage({ authToken: data.token, userProfile: data.user });
          await loadProfiles();
          setAlert('7-Day Free Trial activated!', 'success');
          drawerView = 'workspace';
          render();
        } catch (err) {
          setAlert('Cannot connect to backend server on localhost:5000', 'error');
        }
      });
    }

    if (drawerView === 'workspace') {
      widgetContainer.querySelector('#maw-profile-select')?.addEventListener('change', (e) => {
        const pid = parseInt(e.target.value, 10);
        activeProfile = cachedProfiles.find(p => p.id === pid) || null;
        render();
      });

      widgetContainer.querySelector('#maw-execute-btn')?.addEventListener('click', () => {
        if (!authState.subscription?.isValid) {
          setAlert('Your 7-day trial or subscription has expired. Please upgrade.', 'error');
          return;
        }
        if (!activeProfile) {
          setAlert('Please select or create a category profile first.', 'error');
          return;
        }
        runAutomation(activeProfile);
      });

      widgetContainer.querySelector('#maw-create-profile-btn')?.addEventListener('click', async () => {
        clearAlert();
        const profileName = window.prompt('Profile name?');
        if (!profileName || !profileName.trim()) {
          return;
        }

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
            activeProfile = cachedProfiles.find(p => p.id === data.profileId) || cachedProfiles[0] || null;
            editingProfile = activeProfile ? JSON.parse(JSON.stringify(activeProfile)) : null;
            scanStatusText = '';

            if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
              chrome.runtime.sendMessage({
                action: 'NOTIFY_PROFILE_CREATED',
                profileName: cleanName
              });
            }

            drawerView = 'editor';
            setAlert(`Profile "${cleanName}" created! Click "SCAN MEESHO FORM FIELDS" or fill values below.`, 'success');
          } else {
            setAlert(data.message || 'Failed to create profile', 'error');
          }
        } catch (err) {
          setAlert('Cannot connect to backend server', 'error');
        }
      });

      widgetContainer.querySelector('#maw-edit-prof-btn')?.addEventListener('click', () => {
        if (!activeProfile) return;
        clearAlert();
        editingProfile = JSON.parse(JSON.stringify(activeProfile));
        drawerView = 'editor';
        render();
      });

      widgetContainer.querySelector('#maw-dup-prof-btn')?.addEventListener('click', async () => {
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

      widgetContainer.querySelector('#maw-del-prof-btn')?.addEventListener('click', async () => {
        if (!activeProfile) return;
        if (!confirm(`Delete "${activeProfile.profile_name}"?`)) return;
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

      widgetContainer.querySelector('#maw-export-btn')?.addEventListener('click', async () => {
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

      widgetContainer.querySelector('#maw-import-input')?.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (evt) => {
          try {
            const parsed = JSON.parse(evt.target.result);
            const profiles = Array.isArray(parsed) ? parsed : (parsed.profiles || []);
            const res = await fetch(`${authState.apiBase}/profiles/import/json`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${authState.token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ profiles })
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

      widgetContainer.querySelector('#maw-logout-btn')?.addEventListener('click', async () => {
        await removeStorage(['authToken', 'userProfile']);
        authState.token = null;
        authState.user = null;
        cachedProfiles = [];
        activeProfile = null;
        clearAlert();
        drawerView = 'login';
        render();
      });
    }

    if (drawerView === 'editor') {
      widgetContainer.querySelector('#maw-cancel-edit-btn')?.addEventListener('click', () => {
        clearAlert();
        drawerView = 'workspace';
        render();
      });

      widgetContainer.querySelector('#maw-scan-meesho-btn')?.addEventListener('click', async () => {
        clearAlert();
        const btn = widgetContainer.querySelector('#maw-scan-meesho-btn');
        if (btn) {
          btn.disabled = true;
          btn.textContent = '⏳ Scanning Meesho Fields & Dropdowns...';
        }
        const scan = await window.MeeshoScanner.scanPageFields({ fetchDropdownOptions: true });
        if (scan && scan.rawData) {
          editingProfile.form_data = scan.rawData;
          scanStatusText = `Scan complete! (${scan.schemaCount || scan.fieldsCount} fields detected)`;
          render();
        } else {
          if (btn) {
            btn.disabled = false;
            btn.textContent = '🔍 SCAN MEESHO FORM FIELDS';
          }
          setAlert('No form fields detected on this page.', 'error');
        }
      });

      // Size Multi-Select Dropdown & Table Listeners
      const syncDynamicInputsToMemory = () => {
        if (!editingProfile.form_data) editingProfile.form_data = {};
        if (!editingProfile.form_data.custom_fields) editingProfile.form_data.custom_fields = {};
        if (!editingProfile.form_data.size_rows) editingProfile.form_data.size_rows = {};

        widgetContainer.querySelectorAll('.maw-dynamic-val').forEach(input => {
          const label = input.getAttribute('data-label');
          const key = input.getAttribute('data-key');
          const val = input.type === 'checkbox' ? input.checked : input.value.trim();
          if (label) editingProfile.form_data.custom_fields[label] = val;
          if (key) editingProfile.form_data[key] = val;
        });

        widgetContainer.querySelectorAll('.maw-sz-input').forEach(inp => {
          const sz = inp.getAttribute('data-size');
          const col = inp.getAttribute('data-col');
          if (!editingProfile.form_data.size_rows[sz]) editingProfile.form_data.size_rows[sz] = {};
          editingProfile.form_data.size_rows[sz][col] = inp.value.trim();
        });
      };

      widgetContainer.querySelectorAll('.maw-size-opt-cb').forEach(cb => {
        cb.addEventListener('change', () => {
          syncDynamicInputsToMemory();
          const checked = Array.from(widgetContainer.querySelectorAll('.maw-size-opt-cb:checked')).map(c => c.value);
          editingProfile.form_data.selected_sizes = checked;
          if (!editingProfile.form_data.size_rows) editingProfile.form_data.size_rows = {};
          checked.forEach(sz => {
            if (!editingProfile.form_data.size_rows[sz]) {
              editingProfile.form_data.size_rows[sz] = { meesho_price: '', wrong_price: '', mrp: '', inventory: '', sku_id: '' };
            }
          });
          render();
        });
      });

      widgetContainer.querySelector('#maw-copy-all-sizes-cb')?.addEventListener('change', (e) => {
        copyPriceToAllSizes = e.target.checked;
      });

      widgetContainer.querySelectorAll('.maw-sz-input').forEach(inp => {
        inp.addEventListener('input', (e) => {
          const col = e.target.getAttribute('data-col');
          const rowIdx = parseInt(e.target.getAttribute('data-row-idx'), 10);
          if (copyPriceToAllSizes && rowIdx === 0 && col !== 'sku_id') {
            const val = e.target.value;
            widgetContainer.querySelectorAll(`.maw-sz-input[data-col="${col}"]`).forEach(other => {
              if (other !== e.target) other.value = val;
            });
          }
        });
      });

      widgetContainer.querySelectorAll('.maw-size-del-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          syncDynamicInputsToMemory();
          const delSize = btn.getAttribute('data-del-size');
          const current = editingProfile.form_data.selected_sizes || [];
          editingProfile.form_data.selected_sizes = current.filter(s => s !== delSize);
          if (editingProfile.form_data.size_rows) {
            delete editingProfile.form_data.size_rows[delSize];
          }
          render();
        });
      });

      widgetContainer.querySelector('#maw-save-profile-btn')?.addEventListener('click', async () => {
        syncDynamicInputsToMemory();
        const formData = {
          ...(editingProfile.form_data || {}),
          custom_fields: { ...(editingProfile.form_data?.custom_fields || {}) },
          selected_sizes: editingProfile.form_data?.selected_sizes || [],
          size_rows: editingProfile.form_data?.size_rows || {}
        };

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
            activeProfile = cachedProfiles.find(p => p.id === editingProfile.id) || null;
            drawerView = 'workspace';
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

  async function runAutomation(profile) {
    const statusText = widgetContainer.querySelector('#maw-status-text');
    const progressBar = widgetContainer.querySelector('#maw-progress-bar');
    const progressFill = widgetContainer.querySelector('#maw-progress-fill');
    const executeBtn = widgetContainer.querySelector('#maw-execute-btn');

    if (executeBtn) executeBtn.disabled = true;
    if (progressBar) progressBar.style.display = 'block';
    if (statusText) statusText.textContent = 'Scanning and filling fields...';

    const result = await window.MeeshoAutoFill.executeAutoFill(profile, (progress) => {
      if (progressFill) {
        const pct = Math.min(100, Math.round((progress.current / 12) * 100));
        progressFill.style.width = `${pct}%`;
      }
      if (statusText) {
        statusText.textContent = `Filling: ${progress.lastField}... (${progress.current} done)`;
      }
    });

    if (executeBtn) executeBtn.disabled = false;
    if (progressFill) progressFill.style.width = '100%';

    if (result.success) {
      if (statusText) {
        statusText.style.color = '#15803d';
        statusText.textContent = `✔ Complete! ${result.filledCount} fields filled.`;
      }
      // Log to backend
      if (authState.token) {
        fetch(`${authState.apiBase}/logs`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${authState.token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            profile_id: profile.id,
            category_name: profile.category_name,
            fields_filled_count: result.filledCount,
            status: 'success',
            details: result.report || {}
          })
        }).catch(() => {});
      }
    } else {
      if (statusText) {
        statusText.style.color = '#b91c1c';
        statusText.textContent = result.message || 'No matching fields found.';
      }
    }

    return result;
  }
})();
