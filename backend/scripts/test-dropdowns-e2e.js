// Real Headless Chromium E2E Test for Meesho Scanner, Dropdown Isolation, & AutoFill
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const app = require('../server');
const db = require('../models/db');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function runE2E() {
  console.log('=== Starting Real Chromium E2E Dropdown & AutoFill Test ===');

  const server = app.listen(5088);
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-e2e-'));

  const edgeProc = spawn(edgePath, [
    '--headless',
    '--disable-gpu',
    '--remote-debugging-port=9229',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    'http://localhost:5088/meesho-mock-listing.html'
  ], { stdio: 'ignore' });

  try {
    // Wait for CDP endpoint
    let targetWsUrl = null;
    for (let i = 0; i < 20; i++) {
      await sleep(300);
      try {
        const res = await fetch('http://127.0.0.1:9229/json');
        const targets = await res.json();
        const page = targets.find(t => t.type === 'page' && t.url.includes('5088'));
        if (page && page.webSocketDebuggerUrl) {
          targetWsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch (e) {}
    }

    assert.ok(targetWsUrl, 'Could not connect to headless Edge CDP');
    console.log('✔ Connected to headless Chromium (Edge)');

    const ws = new WebSocket(targetWsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
    });

    let msgId = 1;
    function cdpEval(expression) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const onMessage = (evt) => {
          const msg = JSON.parse(evt.data);
          if (msg.id === id) {
            ws.removeEventListener('message', onMessage);
            if (msg.error) return reject(new Error(msg.error.message));
            if (msg.result?.exceptionDetails) {
              return reject(new Error(msg.result.exceptionDetails.exception?.description || 'Eval exception'));
            }
            resolve(msg.result?.result?.value);
          }
        };
        ws.addEventListener('message', onMessage);
        ws.send(JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: {
            expression,
            awaitPromise: true,
            returnByValue: true
          }
        }));
      });
    }

    // Wait for page scripts to load
    await sleep(600);

    // 1. Run real scanPageFields({ fetchDropdownOptions: true })
    const scanResult = await cdpEval(`
      (async () => {
        const res = await window.MeeshoScanner.scanPageFields({ fetchDropdownOptions: true });
        return {
          schemaCount: res.schemaCount,
          fieldsSchema: res.fieldsSchema
        };
      })()
    `);

    console.log(`✔ Scanned ${scanResult.schemaCount} fields in exact DOM order`);
    const schema = scanResult.fieldsSchema;

    const labels = schema.map(f => f.label);
    assert.deepStrictEqual(labels, [
      'GST',
      'HSN Code',
      'Net Weight (gms)',
      'Style code/ Product ID (optional)',
      'Product Name',
      'Size',
      'Generic Name',
      'Included Components',
      'Net Quantity (N)',
      'COUNTRY OF ORIGIN',
      'Manufacturer Name',
      'Manufacturer Address'
    ], 'Field names or order mismatch!');
    console.log('✔ Exact field names and order verified (all 12 fields)');

    // 2. Verify EVERY dropdown has ONLY its own isolated options
    const byLabel = Object.fromEntries(schema.map(f => [f.label, f]));
    const optLabels = (lbl) => (byLabel[lbl].options || []).map(o => o.label);

    assert.deepStrictEqual(optLabels('GST'), ['5', '18'], 'GST options mismatch');
    assert.deepStrictEqual(optLabels('HSN Code'), ['480220', '621790', '62179090'], 'HSN Code options mismatch');
    assert.strictEqual(byLabel['Size'].fieldType, 'size-multiselect', 'Size must be size-multiselect');
    assert.deepStrictEqual(optLabels('Size'), ['Free Size', 'S', 'M', 'L', 'XL'], 'Size options mismatch');
    assert.deepStrictEqual(optLabels('Generic Name'), ['Craft Supplies', 'Office Supplies', 'Others', 'Sewing Iron-On Transfers', 'Stationery'], 'Generic Name options mismatch');
    assert.deepStrictEqual(optLabels('Net Quantity (N)'), ['1', '2', '3', '4', '5'], 'Net Quantity (N) options mismatch');
    assert.deepStrictEqual(optLabels('COUNTRY OF ORIGIN'), ['India', 'China', 'USA'], 'COUNTRY OF ORIGIN options mismatch');
    console.log('✔ All 6 dropdowns (including Size multi-select checkbox popover) verified individually!');

    // 3. Test AutoFill on all 12 fields + Multi-Size Selection + Dynamic Size Pricing Table
    const fillResult = await cdpEval(`
      (async () => {
        const profile = {
          profile_name: 'E2E Test Profile',
          category_name: 'Product Profile',
          form_data: {
            selected_sizes: ['Free Size', 'M'],
            size_rows: {
              'Free Size': { meesho_price: '299', wrong_price: '279', mrp: '599', inventory: '50', sku_id: 'DTF-FREE' },
              'M': { meesho_price: '349', wrong_price: '319', mrp: '699', inventory: '25', sku_id: 'DTF-M' }
            },
            custom_fields: {
              'GST': '18',
              'HSN Code': '62179090',
              'Net Weight (gms)': '150',
              'Style code/ Product ID (optional)': 'DTF-101',
              'Product Name': 'Pack of 5 Rainbow Floral DTF Stickers',
              'Generic Name': 'Sewing Iron-On Transfers',
              'Included Components': '5 DTF Stickers',
              'Net Quantity (N)': '5',
              'COUNTRY OF ORIGIN': 'India',
              'Manufacturer Name': 'Apex Prints',
              'Manufacturer Address': 'Surat, Gujarat'
            }
          }
        };
        const res = await window.MeeshoAutoFill.executeAutoFill(profile);
        const values = Array.from(document.querySelectorAll('.meesho-input-box input')).map(i => i.value);
        const tableRows = window.MeeshoScanner.parseSizeTableRows().map(r => ({ size: r.size, values: r.values }));
        return { res, values, tableRows };
      })()
    `);

    assert.strictEqual(fillResult.res.success, true, 'AutoFill failed');
    assert.deepStrictEqual(fillResult.values, [
      '18',
      '62179090',
      '150',
      'DTF-101',
      'Pack of 5 Rainbow Floral DTF Stickers',
      'Free Size, M',
      'Sewing Iron-On Transfers',
      '5 DTF Stickers',
      '5',
      'India',
      'Apex Prints',
      'Surat, Gujarat'
    ], 'Filled DOM values mismatch!');

    assert.strictEqual(fillResult.tableRows.length, 2, 'Expected 2 size rows in dynamic table');
    assert.deepStrictEqual(fillResult.tableRows[0], {
      size: 'Free Size',
      values: { meesho_price: '299', wrong_price: '279', mrp: '599', inventory: '50', sku_id: 'DTF-FREE' }
    }, 'Free Size row mismatch!');
    assert.deepStrictEqual(fillResult.tableRows[1], {
      size: 'M',
      values: { meesho_price: '349', wrong_price: '319', mrp: '699', inventory: '25', sku_id: 'DTF-M' }
    }, 'M Size row mismatch!');
    console.log('✔ AutoFill populated all 12 fields + both dynamic Size Table rows (Meesho Price, Wrong Price, MRP, Inventory, SKU)!');

    ws.close();
    console.log('\n====================================================');
    console.log('🎉 REAL CHROMIUM E2E DROPDOWN & AUTOFILL TEST PASSED!');
    console.log('====================================================\n');
  } finally {
    try { edgeProc.kill(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
    server.close();
    await db.close();
  }
}

runE2E().catch(err => {
  console.error('❌ E2E Test Failure:', err);
  process.exit(1);
});
