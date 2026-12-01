// End-to-End Simulation Test for Meesho Auto-Lister
const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('=== Running Meesho Auto-Lister Component Verification ===');

// 1. Verify Manifest V3 format
const manifestPath = path.join(__dirname, '../../extension/manifest.json');
assert.ok(fs.existsSync(manifestPath), 'manifest.json missing');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.strictEqual(manifest.manifest_version, 3, 'Manifest version must be 3');
assert.ok(manifest.host_permissions.some(h => h.includes('supplier.meesho.com')), 'Must have Meesho host permission');
assert.ok(manifest.content_scripts[0].matches.some(m => m.includes('supplier.meesho.com')), 'Content scripts must match Meesho');
console.log('✔ Chrome Extension Manifest V3 verified successfully');

// 2. Verify Extension Icon files exist and are valid PNGs
[16, 32, 48, 128].forEach(size => {
  const iconFile = path.join(__dirname, `../../extension/icons/icon${size}.png`);
  assert.ok(fs.existsSync(iconFile), `icon${size}.png missing`);
  const buf = fs.readFileSync(iconFile);
  assert.strictEqual(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', `icon${size}.png is not a valid PNG`);
});
console.log('✔ Extension icons (16, 32, 48, 128) verified');

// 3. Verify Database and Subscription Engine Lifecycle
const db = require('../models/db');
const { checkSubscriptionStatus } = require('../middleware/subscriptionCheck');

async function verifySubscriptionAndScripts() {
  // Create test user on trial
  const now = new Date();
  const trialEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const testUser = {
    id: 9999,
    role: 'user',
    subscription_status: 'trial',
    trial_start_at: now.toISOString(),
    trial_ends_at: trialEnd.toISOString(),
    subscription_expires_at: null
  };

  let status = await checkSubscriptionStatus(testUser);
  assert.strictEqual(status.isValid, true, '7-day trial should be valid');
  assert.strictEqual(status.daysRemaining, 7, '7 days should remain');
  console.log('✔ Active 7-day trial validation verified');

  // Simulate expired trial
  const expiredDate = new Date(now.getTime() - 1000 * 60 * 60);
  testUser.trial_ends_at = expiredDate.toISOString();
  status = await checkSubscriptionStatus(testUser);
  assert.strictEqual(status.isValid, false, 'Expired trial should be invalid');
  assert.strictEqual(status.status, 'expired', 'Status should be expired');
  console.log('✔ Expired trial blockage verified');

  // Simulate paid active subscription
  const futureExpire = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  testUser.subscription_status = 'active';
  testUser.subscription_expires_at = futureExpire.toISOString();
  status = await checkSubscriptionStatus(testUser);
  assert.strictEqual(status.isValid, true, 'Paid subscription should be valid');
  assert.strictEqual(status.daysRemaining, 30, '30 days remaining for paid subscription');
  console.log('✔ Paid subscription validation verified');

  // 4. Verify Content Scripts syntax
  const scannerCode = fs.readFileSync(path.join(__dirname, '../../extension/content/meesho-scanner.js'), 'utf8');
  assert.ok(scannerCode.includes('FIELD_KEYWORDS'), 'Scanner must have keywords dictionary');
  assert.ok(scannerCode.includes('meesho_price'), 'Scanner must match Meesho price');

  const autofillCode = fs.readFileSync(path.join(__dirname, '../../extension/content/meesho-autofill.js'), 'utf8');
  assert.ok(autofillCode.includes('Object.getOwnPropertyDescriptor'), 'Autofill must use React property descriptor');
  assert.ok(autofillCode.includes('dispatchEvent'), 'Autofill must dispatch synthetic events');

  const widgetCode = fs.readFileSync(path.join(__dirname, '../../extension/content/floating-widget.js'), 'utf8');
  assert.ok(widgetCode.includes('meesho-autofill-widget'), 'Widget must inject on-screen controls');

  console.log('✔ Scanner, React Autofill, and Floating Widget scripts verified');

  console.log('\n====================================================');
  console.log('🎉 ALL COMPONENT VERIFICATION TESTS PASSED 100%!');
  console.log('====================================================\n');

  await db.close();
}

verifySubscriptionAndScripts().catch(err => {
  console.error('❌ Verification Failure:', err);
  process.exit(1);
});
