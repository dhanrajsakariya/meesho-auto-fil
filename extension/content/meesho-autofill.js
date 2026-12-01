// Meesho Auto-Lister Pro - High Reliability Auto-Fill Engine
window.MeeshoAutoFill = (function () {

  /**
   * Safe sleep / delay helper
   */
  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  /**
   * Set text or number input value and trigger React synthetic events
   */
  function setReactValue(element, value) {
    if (!element) return false;

    // If element is a wrapper div containing an input/textarea, target the inner control
    if (
      !(element instanceof HTMLInputElement) &&
      !(element instanceof HTMLTextAreaElement) &&
      !(element instanceof HTMLSelectElement)
    ) {
      const innerControl = element.querySelector('input, textarea');
      if (innerControl) {
        element = innerControl;
      } else {
        return false;
      }
    }

    // Focus element first
    element.focus();

    // Select prototype based on exact element instance
    let prototype = null;
    if (element instanceof HTMLInputElement) {
      prototype = window.HTMLInputElement.prototype;
    } else if (element instanceof HTMLTextAreaElement) {
      prototype = window.HTMLTextAreaElement.prototype;
    } else if (element instanceof HTMLSelectElement) {
      prototype = window.HTMLSelectElement.prototype;
    }

    const lastValue = element.value;

    try {
      const descriptor = prototype ? Object.getOwnPropertyDescriptor(prototype, 'value') : null;
      if (descriptor && descriptor.set) {
        descriptor.set.call(element, value);
      } else {
        element.value = value;
      }
    } catch (e) {
      element.value = value;
    }

    // Reset React's internal _valueTracker so React 16/17/18 always detects the change and fires onChange
    try {
      const tracker = element._valueTracker;
      if (tracker) {
        tracker.setValue(lastValue === String(value) ? '' : lastValue);
      }
    } catch (e) {}

    // Dispatch comprehensive sequence of input events
    element.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));

    // Highlight field visually
    highlightField(element, true);
    return true;
  }

  /**
   * Handle native <select> elements
   */
  function setNativeSelectValue(selectEl, targetValue) {
    if (!selectEl || !selectEl.options) return false;

    selectEl.focus();
    let found = false;
    const targetClean = String(targetValue).toLowerCase().trim();

    for (let i = 0; i < selectEl.options.length; i++) {
      const opt = selectEl.options[i];
      const optText = opt.text.toLowerCase().trim();
      const optVal = opt.value.toLowerCase().trim();

      if (optText === targetClean || optVal === targetClean || optText.includes(targetClean)) {
        selectEl.selectedIndex = i;
        found = true;
        break;
      }
    }

    if (found) {
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      selectEl.dispatchEvent(new Event('blur', { bubbles: true }));
      highlightField(selectEl, true);
      return true;
    }
    return false;
  }

  /**
   * Handle custom React searchable dropdowns (e.g. React-Select, MUI, Meesho Custom Combobox)
   */
  async function setSearchableDropdownValue(containerOrInput, targetValue) {
    if (!containerOrInput || !targetValue) return false;

    const targetClean = String(targetValue).toLowerCase().trim();

    // Ensure any previous menu is closed first
    if (window.MeeshoScanner && window.MeeshoScanner.closeAllOpenMenus) {
      await window.MeeshoScanner.closeAllOpenMenus(null);
    }

    const optionSelectors = '[role="option"], .MuiMenuItem-root, ul li, [class*="option"], [class*="Option"], [class*="menu-item"], [class*="MenuItem"], [class*="dropdown-item"], [class*="DropdownItem"], [class*="ListItem"]';
    const isVis = (el) => {
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const getVisOpts = () => Array.from(document.querySelectorAll(optionSelectors))
      .filter(opt => !opt.closest('#meesho-autofill-widget') && isVis(opt) && !opt.querySelector(optionSelectors));

    const beforeOpts = new Set(getVisOpts());

    // 1. Click to trigger dropdown open
    const clickTarget = containerOrInput.closest('[role="button"], [role="combobox"], div[class*="Select"], div[class*="Dropdown"]') || containerOrInput;
    clickTarget.scrollIntoView({ block: 'center', behavior: 'instant' });
    clickTarget.focus();
    clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    clickTarget.click();

    await sleep(220);

    // 2. If the element is an editable (non-readonly) input, type the search text
    if (containerOrInput.tagName.toLowerCase() === 'input' && !containerOrInput.readOnly) {
      setReactValue(containerOrInput, targetValue);
      await sleep(250);
    } else {
      const innerInput = clickTarget.querySelector('input:not([readonly])');
      if (innerInput) {
        setReactValue(innerInput, targetValue);
        await sleep(250);
      }
    }

    // 3. Find ONLY newly appeared visible options (or fallback to all visible options)
    const allVis = getVisOpts();
    const newlyAppeared = allVis.filter(opt => !beforeOpts.has(opt));
    const options = newlyAppeared.length > 0 ? newlyAppeared : allVis;

    // Exact match first, then substring match
    let matchedOption = options.find(opt => opt.textContent.toLowerCase().trim() === targetClean);
    if (!matchedOption) {
      matchedOption = options.find(opt => opt.textContent.toLowerCase().trim().includes(targetClean));
    }
    if (!matchedOption && options.length === 1) {
      matchedOption = options[0];
    }

    if (matchedOption) {
      matchedOption.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      matchedOption.click();
      await sleep(150);
      highlightField(clickTarget, true);
      return true;
    }

    if (window.MeeshoScanner && window.MeeshoScanner.closeAllOpenMenus) {
      await window.MeeshoScanner.closeAllOpenMenus(clickTarget);
    }
    return false;
  }

  /**
   * Handle Radio buttons and Checkboxes
   */
  function setCheckableValue(el, shouldCheck) {
    if (!el) return false;
    if (el.checked !== shouldCheck) {
      el.click();
      el.checked = shouldCheck;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    highlightField(el, true);
    return true;
  }

  /**
   * Visual indicator when field is automated
   */
  function highlightField(el, isSuccess) {
    try {
      const prevTransition = el.style.transition;
      const prevBoxShadow = el.style.boxShadow;

      el.style.transition = 'all 0.3s ease';
      el.style.boxShadow = isSuccess ? '0 0 0 3px #10b981' : '0 0 0 3px #f43f5e';

      setTimeout(() => {
        el.style.boxShadow = prevBoxShadow;
        el.style.transition = prevTransition;
      }, 1200);
    } catch (e) {
      // Element might be detached, ignore safely
    }
  }

  /**
   * Handle Meesho's Multi-Select Size Checkboxes + Apply Popover
   */
  async function setSizeMultiSelectValue(sizeTriggerEl, selectedSizes) {
    if (!sizeTriggerEl || !Array.isArray(selectedSizes) || selectedSizes.length === 0) return false;

    if (window.MeeshoScanner && window.MeeshoScanner.closeAllOpenMenus) {
      await window.MeeshoScanner.closeAllOpenMenus(null);
    }

    const beforeMenus = new Set(window.MeeshoScanner ? window.MeeshoScanner.getVisibleMenuContainers() : []);
    const clickTarget = sizeTriggerEl.closest('[role="button"], [role="combobox"], div[class*="Select"], div[class*="Dropdown"]') || sizeTriggerEl;
    clickTarget.scrollIntoView({ block: 'center', behavior: 'instant' });
    clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    clickTarget.click();

    await sleep(250);

    const currentMenus = window.MeeshoScanner ? window.MeeshoScanner.getVisibleMenuContainers() : [];
    const newlyOpened = currentMenus.filter(m => !beforeMenus.has(m));
    const targetMenu = newlyOpened.length > 0 ? newlyOpened[newlyOpened.length - 1] : currentMenus[currentMenus.length - 1];

    if (!targetMenu) return false;

    const wantSet = new Set(selectedSizes.map(s => String(s).toLowerCase().trim()));
    const checkboxes = Array.from(targetMenu.querySelectorAll('input[type="checkbox"]'));
    let checkedAny = false;

    for (const cb of checkboxes) {
      const row = cb.closest('label, li, div');
      const label = row ? row.textContent.replace(/[*:]/g, '').trim().toLowerCase() : '';
      const shouldCheck = wantSet.has(label);
      if (cb.checked !== shouldCheck) {
        cb.click();
        cb.checked = shouldCheck;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (shouldCheck) checkedAny = true;
    }

    // Click the "Apply" button inside the popover
    const buttons = Array.from(targetMenu.querySelectorAll('button'));
    const applyBtn = buttons.find(b => b.textContent.trim().toLowerCase() === 'apply');
    if (applyBtn) {
      applyBtn.click();
      await sleep(300);
    } else if (window.MeeshoScanner && window.MeeshoScanner.closeAllOpenMenus) {
      await window.MeeshoScanner.closeAllOpenMenus(clickTarget);
    }

    if (checkedAny) highlightField(clickTarget, true);
    return checkedAny;
  }

  /**
   * Populate Meesho's dynamic Size Pricing & Inventory Table rows
   */
  async function fillSizeTableRows(sizeRowsMap) {
    if (!sizeRowsMap || Object.keys(sizeRowsMap).length === 0) return 0;
    if (!window.MeeshoScanner || !window.MeeshoScanner.parseSizeTableRows) return 0;

    // Poll up to 1.5s for Meesho's React Size Table to finish rendering after Size Apply
    let tableRows = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      tableRows = window.MeeshoScanner.parseSizeTableRows();
      if (tableRows.length > 0) break;
      await sleep(250);
    }
    if (tableRows.length === 0) return 0;

    let cellsFilled = 0;

    // Build case-insensitive lookup
    const normalizedMap = {};
    const entries = Object.entries(sizeRowsMap);
    for (const [sz, vals] of entries) {
      normalizedMap[sz.toLowerCase().trim()] = vals;
    }

    const cols = ['meesho_price', 'wrong_price', 'mrp', 'inventory', 'sku_id'];

    for (let idx = 0; idx < tableRows.length; idx++) {
      // Determine target values for this row once
      const initialRow = tableRows[idx];
      const rowSizeKey = (initialRow.size || '').toLowerCase().trim();
      let vals = normalizedMap[rowSizeKey];

      if (!vals && initialRow.rowEl) {
        const rowTxt = (initialRow.rowEl.textContent || '').toLowerCase();
        for (const [szKey, szVals] of entries) {
          if (rowTxt.includes(szKey.toLowerCase().trim())) {
            vals = szVals;
            break;
          }
        }
      }
      if (!vals && tableRows.length === 1 && entries.length === 1) {
        vals = entries[0][1];
      }
      if (!vals && entries[idx]) {
        vals = entries[idx][1];
      }
      if (!vals) continue;

      for (const col of cols) {
        if (vals[col] === undefined || vals[col] === '') continue;

        // Re-query live DOM row before each cell in case Meesho React re-rendered the row after meesho_price
        const freshRows = window.MeeshoScanner.parseSizeTableRows();
        const freshRow = freshRows[idx] || initialRow;
        const targetInput = freshRow?.elements?.[col];

        if (targetInput && !targetInput.disabled) {
          if (setReactValue(targetInput, vals[col])) {
            cellsFilled++;
          }
          // Wait slightly longer after meesho_price so Meesho's auto-calculation finishes before we set wrong_price
          await sleep(col === 'meesho_price' ? 250 : 90);
        }
      }
    }
    return cellsFilled;
  }

  /**
   * Main Auto-Fill Pipeline for a given Category Profile
   */
  async function executeAutoFill(profile, onProgressCallback = null) {
    if (!profile || !profile.form_data) {
      return { success: false, message: 'Invalid profile data provided' };
    }

    const formData = profile.form_data;
    const scanResult = await window.MeeshoScanner.scanPageFields({ fetchDropdownOptions: false });
    const identified = scanResult.identified;

    let filledCount = 0;
    const report = {
      profileName: profile.profile_name,
      categoryName: profile.category_name,
      totalScanned: identified.length,
      filledFields: [],
      unmatchedFields: []
    };

    const customFields = formData.custom_fields || {};
    const selectedSizes = Array.isArray(formData.selected_sizes) ? formData.selected_sizes : [];
    const sizeRows = formData.size_rows || {};
    let sizeTableFilled = false;

    for (let i = 0; i < identified.length; i++) {
      const item = identified[i];
      const matchedKey = item.matchedKey;
      const el = item.element;

      // Handle Size Multi-Select field AND immediately fill its Size Table rows in exact order
      if (item.fieldType === 'size-multiselect' || item.cleanLabel.toLowerCase() === 'size') {
        if (selectedSizes.length > 0) {
          const ok = await setSizeMultiSelectValue(el, selectedSizes);
          if (ok) {
            filledCount++;
            report.filledFields.push({ key: 'size', value: selectedSizes.join(', '), label: item.labelText });
          }
          await sleep(250);
        }
        if (Object.keys(sizeRows).length > 0) {
          const sizeCellsFilled = await fillSizeTableRows(sizeRows);
          filledCount += sizeCellsFilled;
          sizeTableFilled = true;
          if (sizeCellsFilled > 0) {
            report.filledFields.push({ key: 'size_rows', value: `${sizeCellsFilled} table cells`, label: 'Size Pricing Table' });
          }
        }
        continue;
      }

      // Exact label match first, then semantic key fallback
      let val = undefined;
      if (item.cleanLabel && customFields[item.cleanLabel] !== undefined && customFields[item.cleanLabel] !== '') {
        val = customFields[item.cleanLabel];
      } else if (matchedKey && formData[matchedKey] !== undefined && formData[matchedKey] !== '') {
        val = formData[matchedKey];
      }

      if (val === undefined || val === null || val === '') continue;

      let success = false;

      // Handle based on detected field type
      if (item.fieldType === 'text' || item.fieldType === 'number' || item.fieldType === 'textarea') {
        success = setReactValue(el, val);
      } else if (item.fieldType === 'select') {
        success = setNativeSelectValue(el, val);
      } else if (item.fieldType === 'searchable-dropdown') {
        success = await setSearchableDropdownValue(el, val);
      } else if (item.fieldType === 'checkbox' || item.fieldType === 'radio') {
        success = setCheckableValue(el, true);
      } else {
        // Fallback: if it's a native input, setReactValue; otherwise try custom dropdown click-and-select
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
          success = setReactValue(el, val);
        } else {
          success = await setSearchableDropdownValue(el, val);
        }
      }

      if (success) {
        filledCount++;
        report.filledFields.push({ key: matchedKey, value: val, label: item.labelText });
      }

      if (onProgressCallback) {
        onProgressCallback({
          current: filledCount,
          total: Object.keys(formData).length,
          lastField: item.labelText || matchedKey
        });
      }

      // Short delay between fields to allow React state updates
      await sleep(100);
    }

    // Fallback: if Size field wasn't matched in loop but sizeRows exist, fill Size Table now
    if (!sizeTableFilled && Object.keys(sizeRows).length > 0) {
      await sleep(200);
      const sizeCellsFilled = await fillSizeTableRows(sizeRows);
      filledCount += sizeCellsFilled;
      if (sizeCellsFilled > 0) {
        report.filledFields.push({ key: 'size_rows', value: `${sizeCellsFilled} table cells`, label: 'Size Pricing Table' });
      }
    }

    return {
      success: filledCount > 0,
      filledCount,
      report,
      message: filledCount > 0 ? `Successfully filled ${filledCount} fields!` : 'No matching fields found on this page.'
    };
  }

  return {
    executeAutoFill,
    setReactValue,
    setNativeSelectValue,
    setSearchableDropdownValue,
    setCheckableValue
  };
})();
