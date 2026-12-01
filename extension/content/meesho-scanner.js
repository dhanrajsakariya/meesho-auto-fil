// Meesho Catalog Autofill Pro - Exact Field, Order & Isolated Dropdown Options Scanner
window.MeeshoScanner = (function () {

  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  const FIELD_KEYWORDS = {
    product_name: ['product name', 'product title', 'item name', 'catalog name', 'title'],
    description: ['product description', 'description', 'about item', 'details'],
    net_quantity: ['net quantity (n)', 'net quantity', 'quantity (n)'],
    included_components: ['included components', 'components'],
    generic_name: ['generic name', 'generic'],
    style_code: ['style code/ product id', 'style code', 'product id', 'sku'],
    size: ['size'],
    meesho_price: ['meesho price', 'your price', 'selling price', 'seller price', 'listing price'],
    mrp: ['mrp', 'maximum retail price', 'market price', 'original price'],
    wrong_defective_return_price: ['wrong/defective return', 'return price', 'defective return price', 'special return price'],
    inventory: ['inventory', 'quantity', 'stock', 'available quantity'],
    gst_percentage: ['gst', 'gst %', 'gst percentage', 'tax rate'],
    hsn_code: ['hsn code', 'hsn', 'commodity code'],
    brand: ['brand', 'brand name', 'select brand'],
    fabric: ['fabric', 'material', 'fabric type'],
    pattern: ['pattern', 'print', 'design'],
    color: ['color', 'colour', 'primary color', 'shade'],
    weight_grams: ['net weight (gms)', 'net weight', 'weight (gms)', 'weight', 'package weight'],
    country_of_origin: ['country of origin', 'origin', 'made in'],
    manufacturer_name: ['manufacturer name'],
    manufacturer_address: ['manufacturer address'],
    manufacturer_pincode: ['manufacturer pincode'],
    packer_name: ['packer name'],
    packer_address: ['packer address'],
    packer_pincode: ['packer pincode'],
    importer_name: ['importer name'],
    importer_address: ['importer address'],
    importer_pincode: ['importer pincode']
  };

  const IGNORE_LABEL_TEXTS = new Set([
    'select', 'select...', 'find relevant hsn code >', 'find relevant hsn code',
    'add images', 'change', 'upload', 'generate product name', 'save & exit',
    'next', 'discard catalog', 'save and go back', 'submit catalog', 'learn to upload single catalog'
  ]);

  function cleanText(str) {
    return (str || '').replace(/[*:]/g, '').replace(/\s+/g, ' ').trim();
  }

  function isValidLabelText(text) {
    const c = cleanText(text).toLowerCase();
    if (!c || c.length < 2 || c.length > 75) return false;
    if (/^\d+\s*\/\s*\d+$/.test(c)) return false; // Ignore character counters like 29/1400
    if (IGNORE_LABEL_TEXTS.has(c)) return false;
    if (c.startsWith('enter ') || c.startsWith('select ')) return false;
    return true;
  }

  function isElementVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  /**
   * Robust Meesho Label Finder
   */
  function getElementLabel(el) {
    const ownValClean = el.value ? cleanText(el.value).toLowerCase() : '';
    const isNotOwnVal = (txt) => !ownValClean || cleanText(txt).toLowerCase() !== ownValClean;

    if (el.getAttribute('aria-label') && isValidLabelText(el.getAttribute('aria-label'))) {
      return el.getAttribute('aria-label').trim();
    }

    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (label && isValidLabelText(label.textContent) && isNotOwnVal(label.textContent)) {
        return label.textContent.trim();
      }
    }

    const parentLabel = el.closest('label');
    if (parentLabel && isValidLabelText(parentLabel.textContent) && isNotOwnVal(parentLabel.textContent)) {
      return parentLabel.textContent.trim();
    }

    let curr = el;
    for (let depth = 0; depth < 5 && curr && curr !== document.body; depth++) {
      const parent = curr.parentElement;
      if (!parent) break;

      let prev = curr.previousElementSibling;
      while (prev) {
        if (!prev.querySelector('input, select, textarea')) {
          const txt = cleanText(prev.textContent);
          if (isValidLabelText(txt) && isNotOwnVal(txt)) {
            return txt;
          }
        }
        prev = prev.previousElementSibling;
      }

      const labelCandidates = parent.querySelectorAll('label, p, span, div');
      for (const cand of labelCandidates) {
        if (cand === el || cand.contains(el) || el.contains(cand)) continue;
        if (cand.querySelector('input, select, textarea')) continue;
        if (cand.children.length <= 2) {
          const txt = cleanText(cand.textContent);
          if (isValidLabelText(txt) && isNotOwnVal(txt)) {
            return txt;
          }
        }
      }

      curr = parent;
    }

    if (el.placeholder) {
      const ph = el.placeholder.replace(/^Enter\s+/i, '').replace(/^Select\s+/i, '').trim();
      if (isValidLabelText(ph)) return ph;
    }

    return el.name || el.id || '';
  }

  /**
   * Detect true Meesho section heading (must wrap >= 2 fields so individual field labels aren't treated as sections)
   */
  function getElementSection(el) {
    let curr = el.parentElement;
    for (let depth = 0; depth < 12 && curr && curr !== document.body; depth++) {
      const fieldCount = curr.querySelectorAll('input:not([type="hidden"]), select, textarea').length;
      if (fieldCount >= 2) {
        const heading = curr.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > div > h1, :scope > div > h2, :scope > div > h3, :scope > div > h4, :scope > div > p');
        if (heading && !heading.contains(el) && !heading.querySelector('input, select, textarea')) {
          const txt = cleanText(heading.textContent);
          if (txt.length >= 4 && txt.length <= 45 && !/^\d+\s*\/\s*\d+$/.test(txt) && !txt.toLowerCase().includes('copy input')) {
            return txt.toUpperCase();
          }
        }
      }
      curr = curr.parentElement;
    }
    return 'PRODUCT DETAILS';
  }

  function matchFieldKey(labelText) {
    if (!labelText) return null;
    const clean = cleanText(labelText).toLowerCase();
    for (const [key, keywords] of Object.entries(FIELD_KEYWORDS)) {
      for (const kw of keywords) {
        if (clean === kw || clean.startsWith(kw) || clean.includes(kw)) {
          return key;
        }
      }
    }
    return null;
  }

  function isDropdownElement(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'select') return true;
    const ph = (el.placeholder || '').trim().toLowerCase();
    if (ph === 'select' || ph.startsWith('select ')) return true;
    if (el.getAttribute('role') === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox') return true;
    if (el.readOnly && tag === 'input') return true;
    const parent = el.parentElement;
    if (parent && parent.querySelector('svg') && !ph.startsWith('enter ')) {
      if (tag === 'div' || el.getAttribute('role') === 'button') return true;
    }
    return false;
  }

  function detectFieldType(el) {
    const tagName = el.tagName.toLowerCase();
    if (tagName === 'textarea') return 'textarea';
    if (tagName === 'select') return 'select';

    if (tagName === 'input') {
      const type = (el.type || 'text').toLowerCase();
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (isDropdownElement(el)) return 'searchable-dropdown';
      if (type === 'number') return 'number';
      return 'text';
    }

    if (isDropdownElement(el)) return 'searchable-dropdown';
    return 'unknown';
  }

  function getElementValue(el, fieldType) {
    if (fieldType === 'checkbox' || fieldType === 'radio') {
      return el.checked;
    }
    if (fieldType === 'select') {
      const opt = el.options && el.options[el.selectedIndex];
      return opt && opt.value ? opt.value.trim() : (el.value || '').trim();
    }
    if (el.value !== undefined && el.value !== '') {
      const v = String(el.value).trim();
      if (v.toLowerCase() !== 'select') return v;
    }
    if (fieldType === 'searchable-dropdown') {
      const txt = (el.textContent || '').trim();
      if (txt && txt.toLowerCase() !== 'select' && !txt.toLowerCase().startsWith('select ')) {
        return txt;
      }
    }
    return '';
  }

  const SIZE_ROW_INPUT_NAMES = new Set([
    'meesho_price',
    'only_wrong_return_price',
    'product_mrp',
    'inventory',
    'supplier_sku_id'
  ]);

  function isSizeTableInput(el, cleanLabel) {
    const nm = (el.name || '').toLowerCase().trim();
    const id = (el.id || '').toLowerCase().trim();
    const lbl = (cleanLabel || '').toLowerCase().trim();
    if (SIZE_ROW_INPUT_NAMES.has(nm) || SIZE_ROW_INPUT_NAMES.has(id) || SIZE_ROW_INPUT_NAMES.has(lbl)) {
      return true;
    }
    if (lbl === 'checkbox' || lbl.includes('copy price details to all sizes')) {
      return true;
    }
    return false;
  }

  /**
   * Detect Meesho's dynamic Size Pricing Table (supports both <table> and Meesho's <div> grid with meesho_price/product_mrp inputs)
   */
  function findSizeTable() {
    const tables = Array.from(document.querySelectorAll('table, div[role="table"]'));
    for (const tbl of tables) {
      if (tbl.closest('#meesho-autofill-widget')) continue;
      if (!isElementVisible(tbl)) continue;
      const headerText = (tbl.querySelector('thead, [role="rowgroup"]')?.textContent || tbl.textContent || '').toLowerCase();
      if (headerText.includes('meesho price') && headerText.includes('mrp') && headerText.includes('inventory')) {
        return tbl;
      }
    }
    return null;
  }

  function parseSizeTableRows() {
    const tbl = findSizeTable();

    if (tbl) {
      const headerCells = Array.from(tbl.querySelectorAll('thead th, thead td, [role="columnheader"]'));
      const colMap = { meesho_price: -1, wrong_price: -1, mrp: -1, inventory: -1, sku_id: -1, size: 0 };

      headerCells.forEach((cell, idx) => {
        const t = cleanText(cell.textContent).toLowerCase();
        if (t === 'size') colMap.size = idx;
        else if (t.includes('meesho price')) colMap.meesho_price = idx;
        else if (t.includes('wrong') || t.includes('defective') || t.includes('return')) colMap.wrong_price = idx;
        else if (t.includes('mrp')) colMap.mrp = idx;
        else if (t.includes('inventory')) colMap.inventory = idx;
        else if (t.includes('sku')) colMap.sku_id = idx;
      });

      const bodyRows = Array.from(tbl.querySelectorAll('tbody tr, [role="row"]')).filter(tr => {
        if (tr.closest('thead')) return false;
        return tr.querySelectorAll('input').length >= 3;
      });

      if (bodyRows.length > 0) {
        return bodyRows.map(tr => {
          const cells = Array.from(tr.querySelectorAll('td, [role="cell"]'));
          const inputs = Array.from(tr.querySelectorAll('input'));
          const sizeText = cells[colMap.size] ? cleanText(cells[colMap.size].textContent) : '';

          const getInputAt = (colIdx, fallbackIdx) => {
            if (colIdx >= 0 && cells[colIdx]) {
              const inp = cells[colIdx].querySelector('input');
              if (inp) return inp;
            }
            return inputs[fallbackIdx] || null;
          };

          const meeshoPriceEl = tr.querySelector('input[name*="meesho_price"]') || getInputAt(colMap.meesho_price, 0);
          const wrongPriceEl = tr.querySelector('input[name*="wrong_return_price"]') || getInputAt(colMap.wrong_price, 1);
          const mrpEl = tr.querySelector('input[name*="mrp"]') || getInputAt(colMap.mrp, 2);
          const inventoryEl = tr.querySelector('input[name*="inventory"]') || getInputAt(colMap.inventory, 3);
          const skuEl = tr.querySelector('input[name*="sku_id"]') || getInputAt(colMap.sku_id, 4);

          return {
            size: sizeText,
            rowEl: tr,
            elements: {
              meesho_price: meeshoPriceEl,
              wrong_price: wrongPriceEl,
              mrp: mrpEl,
              inventory: inventoryEl,
              sku_id: skuEl
            },
            values: {
              meesho_price: meeshoPriceEl ? meeshoPriceEl.value.trim() : '',
              wrong_price: wrongPriceEl ? wrongPriceEl.value.trim() : '',
              mrp: mrpEl ? mrpEl.value.trim() : '',
              inventory: inventoryEl ? inventoryEl.value.trim() : '',
              sku_id: skuEl ? skuEl.value.trim() : ''
            }
          };
        });
      }
    }

    // Meesho's <div>-based Size Grid (inputs named meesho_price, only_wrong_return_price, product_mrp, inventory, supplier_sku_id)
    const getVisibleByName = (sel) => Array.from(document.querySelectorAll(sel))
      .filter(inp => !inp.closest('#meesho-autofill-widget') && isElementVisible(inp));

    const priceInputs = getVisibleByName('input[name*="meesho_price"], input[id*="meesho_price"]');
    const allWrongInputs = getVisibleByName('input[name*="wrong_return_price"], input[id*="wrong_return_price"], input[name*="wrong"], input[name*="defective"]');
    const allMrpInputs = getVisibleByName('input[name*="mrp"], input[id*="mrp"]');
    const allInvInputs = getVisibleByName('input[name*="inventory"], input[id*="inventory"]');
    const allSkuInputs = getVisibleByName('input[name*="sku_id"], input[id*="sku_id"], input[name*="sku"]');

    const HEADER_WORDS = new Set(['size', 'meesho price', 'wrong/defective returns price', 'mrp', 'inventory', 'sku id (optional)', 'actions', 'delete']);

    return priceInputs.map((priceInp, idx) => {
      // Walk up up to 15 levels to find the tightest row container that holds this size's inputs
      let rowEl = priceInp.parentElement;
      let foundRow = null;
      for (let d = 0; d < 15 && rowEl && rowEl !== document.body; d++) {
        const hasMrp = rowEl.querySelector('input[name*="mrp"], input[id*="mrp"]');
        const hasInv = rowEl.querySelector('input[name*="inventory"], input[id*="inventory"]');
        const priceCount = rowEl.querySelectorAll('input[name*="meesho_price"], input[id*="meesho_price"]').length;
        if (hasMrp && hasInv && priceCount === 1) {
          foundRow = rowEl;
          break;
        }
        rowEl = rowEl.parentElement;
      }
      rowEl = foundRow || priceInp.parentElement;

      const allRowInputs = rowEl
        ? Array.from(rowEl.querySelectorAll('input:not([type="checkbox"]):not([type="radio"])')).filter(inp => isElementVisible(inp))
        : [];

      const wrongEl = (foundRow && foundRow.querySelector('input[name*="wrong_return_price"], input[id*="wrong_return_price"], input[name*="wrong"], input[name*="defective"]'))
        || allWrongInputs[idx]
        || allRowInputs[1]
        || null;
      const mrpEl = (foundRow && foundRow.querySelector('input[name*="mrp"], input[id*="mrp"]'))
        || allMrpInputs[idx]
        || allRowInputs[2]
        || null;
      const invEl = (foundRow && foundRow.querySelector('input[name*="inventory"], input[id*="inventory"]'))
        || allInvInputs[idx]
        || allRowInputs[3]
        || null;
      const skuEl = (foundRow && foundRow.querySelector('input[name*="sku_id"], input[id*="sku_id"], input[name*="sku"]'))
        || allSkuInputs[idx]
        || allRowInputs[4]
        || null;

      let sizeText = '';
      const textLeaves = Array.from(rowEl.querySelectorAll('p, span, div, td')).filter(c => {
        if (c.querySelector('input, button')) return false;
        const txt = cleanText(c.textContent);
        if (!txt || txt.length > 25) return false;
        if (HEADER_WORDS.has(txt.toLowerCase())) return false;
        return true;
      });
      if (textLeaves.length > 0) {
        sizeText = cleanText(textLeaves[0].textContent);
      }

      return {
        size: sizeText || 'Free Size',
        rowEl,
        elements: {
          meesho_price: priceInp,
          wrong_price: wrongEl,
          mrp: mrpEl,
          inventory: invEl,
          sku_id: skuEl
        },
        values: {
          meesho_price: priceInp.value.trim(),
          wrong_price: wrongEl ? wrongEl.value.trim() : '',
          mrp: mrpEl ? mrpEl.value.trim() : '',
          inventory: invEl ? invEl.value.trim() : '',
          sku_id: skuEl ? skuEl.value.trim() : ''
        }
      };
    }).filter(Boolean);
  }
  /**
   * Find all currently visible dropdown option containers on the page
   */
  const MENU_CONTAINER_SELECTORS = [
    '[role="listbox"]',
    '.MuiMenu-paper',
    '.MuiPopover-paper',
    'ul[class*="Menu"]',
    'div[class*="MenuList"]',
    'div[class*="menu"]',
    'div[class*="dropdown-menu"]',
    'div[class*="Popover"]'
  ].join(', ');

  const OPTION_ITEM_SELECTORS = [
    '[role="option"]',
    '.MuiMenuItem-root',
    'ul li',
    '[class*="option"]',
    '[class*="Option"]',
    '[class*="menu-item"]',
    '[class*="MenuItem"]',
    '[class*="dropdown-item"]',
    '[class*="DropdownItem"]',
    '[class*="ListItem"]'
  ].join(', ');

  function getVisibleOptionElements() {
    return Array.from(document.querySelectorAll(OPTION_ITEM_SELECTORS)).filter(opt => {
      if (opt.closest('#meesho-autofill-widget')) return false;
      if (!isElementVisible(opt)) return false;
      if (opt.querySelector(OPTION_ITEM_SELECTORS)) return false;
      return true;
    });
  }

  function getVisibleCheckboxes() {
    return Array.from(document.querySelectorAll('input[type="checkbox"]')).filter(cb => {
      if (cb.closest('#meesho-autofill-widget')) return false;
      if (cb.closest('label, li, div') && !isElementVisible(cb.closest('label, li, div'))) return false;
      return true;
    });
  }

  function getVisibleMenuContainers() {
    const all = Array.from(document.querySelectorAll(MENU_CONTAINER_SELECTORS));
    return all.filter(c => !c.closest('#meesho-autofill-widget') && isElementVisible(c));
  }

  /**
   * Force-close any open dropdown menu/backdrop before moving to the next field
   */
  async function closeAllOpenMenus(clickTarget, openedOpts = []) {
    const backdrops = document.querySelectorAll('.MuiBackdrop-root, [class*="backdrop"], [class*="Backdrop"]');
    backdrops.forEach(bd => {
      if (!bd.closest('#meesho-autofill-widget') && isElementVisible(bd)) {
        bd.click();
      }
    });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', keyCode: 27, bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    document.body.click();

    await sleep(120);

    const stillOpen = openedOpts.some(o => document.body.contains(o) && isElementVisible(o));
    if ((stillOpen || getVisibleMenuContainers().length > 0) && clickTarget) {
      clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      clickTarget.click();
      await sleep(120);
    }
  }

  /**
   * Scrape live options from ONLY the newly appeared option elements for this specific dropdown
   */
  async function scrapeDropdownOptions(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'select' && el.options) {
      const opts = Array.from(el.options)
        .filter(o => o.value !== '' || (o.text && o.text.trim().toLowerCase() !== 'select'))
        .map(o => ({ value: o.value || o.text.trim(), label: o.text.trim() }));
      return { options: opts, isMultiSelect: false };
    }

    let openedOpts = [];
    const clickTarget = el.closest('[role="button"], [role="combobox"], div[class*="Select"], div[class*="Dropdown"]') || el;

    try {
      await closeAllOpenMenus(null);

      const beforeOptions = new Set(getVisibleOptionElements());
      const beforeCheckboxes = new Set(getVisibleCheckboxes());

      clickTarget.scrollIntoView({ block: 'center', behavior: 'instant' });
      clickTarget.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      clickTarget.click();

      let newOptions = [];
      let newCheckboxes = [];

      for (let attempt = 0; attempt < 8; attempt++) {
        await sleep(80);
        newCheckboxes = getVisibleCheckboxes().filter(cb => !beforeCheckboxes.has(cb));
        newOptions = getVisibleOptionElements().filter(opt => !beforeOptions.has(opt));
        if (newCheckboxes.length > 0 || newOptions.length > 0) {
          break;
        }
      }

      const options = [];
      const seen = new Set();
      let isMultiSelect = false;

      if (newCheckboxes.length > 0) {
        isMultiSelect = true;
        openedOpts = newCheckboxes.map(cb => cb.closest('label, li, div')).filter(Boolean);
        newCheckboxes.forEach(cb => {
          const row = cb.closest('label, li, div');
          const label = row ? cleanText(row.textContent) : '';
          if (label && !seen.has(label)) {
            seen.add(label);
            options.push({ value: label, label });
          }
        });
      } else if (newOptions.length > 0) {
        openedOpts = newOptions;
        newOptions.forEach(opt => {
          const label = (opt.textContent || '').trim();
          if (label && label.toLowerCase() !== 'select' && !seen.has(label)) {
            seen.add(label);
            options.push({ value: label, label });
          }
        });
      }

      await closeAllOpenMenus(clickTarget, openedOpts);
      return { options, isMultiSelect };
    } catch (e) {
      await closeAllOpenMenus(clickTarget, openedOpts);
      return { options: [], isMultiSelect: false };
    }
  }

  /**
   * Scan entire Meesho listing page in exact DOM order.
   */
  async function scanPageFields(opts = {}) {
    const fetchDropdownOptions = Boolean(opts.fetchDropdownOptions);
    const identified = [];
    const fieldsSchema = [];
    const seenLabels = new Set();
    const rawData = { custom_fields: {}, fields_schema: [] };
    let capturedCount = 0;

    const selectors = [
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="file"])',
      'textarea',
      'select',
      '[role="combobox"]',
      '[aria-haspopup="listbox"]'
    ];

    const sizeTableEl = findSizeTable();
    const sizeRowsData = parseSizeTableRows();
    if (sizeRowsData.length > 0) {
      rawData.selected_sizes = sizeRowsData.map(r => r.size).filter(Boolean);
      rawData.size_rows = {};
      sizeRowsData.forEach(r => {
        if (r.size) {
          rawData.size_rows[r.size] = r.values;
        }
      });
    }

    const elements = document.querySelectorAll(selectors.join(', '));

    for (let index = 0; index < elements.length; index++) {
      const el = elements[index];
      if (el.closest('#meesho-autofill-widget')) continue;
      if (el.closest('.MuiPopover-root, .MuiPopover-paper, .MuiMenu-paper, [role="listbox"], [role="presentation"]')) continue;
      if (el.getAttribute('aria-hidden') === 'true') continue; // Skip MUI TextareaAutosize shadow textarea
      if (el.tagName.toLowerCase() === 'textarea' && !isElementVisible(el)) continue;
      if (sizeTableEl && sizeTableEl.contains(el)) continue; // Handled dynamically by size_rows
      if (el.offsetParent === null && el.type !== 'radio' && el.type !== 'checkbox') continue;
      if ((el.type === 'checkbox' || el.type === 'radio') && el.parentElement && !isElementVisible(el.parentElement)) continue;

      const labelText = getElementLabel(el);
      const cleanLabel = cleanText(labelText);
      if (!cleanLabel || cleanLabel.toLowerCase() === 'select') continue;
      if (isSizeTableInput(el, cleanLabel)) continue;

      const matchedKey = matchFieldKey(labelText);
      let fieldType = detectFieldType(el);
      const currentValue = getElementValue(el, fieldType);
      const section = getElementSection(el);

      let options = [];
      if (fieldType === 'select') {
        const scraped = await scrapeDropdownOptions(el);
        options = scraped.options;
      } else if (fetchDropdownOptions && fieldType === 'searchable-dropdown') {
        const scraped = await scrapeDropdownOptions(el);
        options = scraped.options;
        if (scraped.isMultiSelect || cleanLabel.toLowerCase() === 'size') {
          fieldType = 'size-multiselect';
        }
      } else if (cleanLabel.toLowerCase() === 'size' && fieldType === 'searchable-dropdown') {
        fieldType = 'size-multiselect';
      }

      const fieldInfo = {
        index,
        element: el,
        labelText,
        cleanLabel,
        section,
        matchedKey,
        fieldType,
        options,
        currentValue,
        name: el.name || '',
        id: el.id || '',
        placeholder: el.placeholder || (fieldType.includes('dropdown') || fieldType === 'select' ? 'Select' : `Enter ${cleanLabel}`)
      };

      identified.push(fieldInfo);

      if (!seenLabels.has(cleanLabel.toLowerCase())) {
        seenLabels.add(cleanLabel.toLowerCase());
        fieldsSchema.push({
          label: cleanLabel,
          section,
          fieldType,
          matchedKey,
          placeholder: fieldInfo.placeholder,
          options
        });
      }

      if (currentValue !== '' && currentValue !== false) {
        if (matchedKey) {
          rawData[matchedKey] = currentValue;
        }
        rawData.custom_fields[cleanLabel] = currentValue;
        capturedCount++;
      }
    }

    rawData.fields_schema = fieldsSchema;

    return {
      fieldsCount: identified.length,
      schemaCount: fieldsSchema.length,
      capturedCount,
      fieldsSchema,
      identified,
      rawData
    };
  }

  return {
    scanPageFields,
    matchFieldKey,
    detectFieldType,
    getElementLabel,
    closeAllOpenMenus,
    findSizeTable,
    parseSizeTableRows,
    getVisibleMenuContainers,
    FIELD_KEYWORDS
  };
})();
