// Comprehensive Backend API & Database Test Suite
const assert = require('assert');
const app = require('../server');
const db = require('../models/db');

async function runTests() {
  console.log('=== Starting Meesho Auto-Lister API Test Suite ===');

  const server = app.listen(5099);
  const BASE_URL = 'http://localhost:5099/api';

  try {
    // 1. Health check
    const healthRes = await fetch(`${BASE_URL}/health`);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthJson.status, 'online', 'Health check failed');
    console.log('✔ Health check passed');

    // 2. Admin Login
    const adminLoginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@meeshoautofill.com',
        password: 'Admin@123456'
      })
    });
    const adminLoginJson = await adminLoginRes.json();
    assert.strictEqual(adminLoginJson.success, true, 'Admin login failed');
    assert.ok(adminLoginJson.token, 'Admin token missing');
    const adminToken = adminLoginJson.token;
    console.log('✔ Admin login verified');

    // 3. User Signup with 7-Day Trial
    const testEmail = `testuser_${Date.now()}@example.com`;
    const signupRes = await fetch(`${BASE_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Anita Sharma',
        email: testEmail,
        phone: '+919811223344',
        password: 'Password@123'
      })
    });
    const signupJson = await signupRes.json();
    assert.strictEqual(signupJson.success, true, 'Signup failed');
    assert.strictEqual(signupJson.subscription.status, 'trial', 'Trial status should be trial');
    assert.strictEqual(signupJson.subscription.daysRemaining, 7, 'Free trial should be 7 days');
    const userToken = signupJson.token;
    console.log('✔ User signup and 7-day trial validation verified');

    // 4. Profiles CRUD
    const getProfilesRes = await fetch(`${BASE_URL}/profiles`, {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const getProfilesJson = await getProfilesRes.json();
    assert.strictEqual(getProfilesJson.success, true);
    assert.ok(Array.isArray(getProfilesJson.profiles), 'Profiles should be an array');
    console.log(`✔ Profiles retrieved (${getProfilesJson.profiles.length} profiles found)`);

    // Create a new custom category profile
    const createProfileRes = await fetch(`${BASE_URL}/profiles`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${userToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        profile_name: 'Handmade Wooden Toys',
        category_name: 'Toys & Baby Care',
        sub_category: 'Wooden Toys',
        form_data: {
          product_name: 'Eco-Friendly Non-Toxic Wooden Building Blocks for Kids',
          mrp: '899',
          meesho_price: '349',
          inventory: '50'
        }
      })
    });
    const createProfileJson = await createProfileRes.json();
    assert.strictEqual(createProfileJson.success, true);
    const newProfileId = createProfileJson.profileId;
    console.log('✔ Custom category profile created successfully');

    // Export JSON
    const exportRes = await fetch(`${BASE_URL}/profiles/export/json`, {
      headers: { 'Authorization': `Bearer ${userToken}` }
    });
    const exportJson = await exportRes.json();
    assert.strictEqual(exportJson.app, 'Meesho Auto-Lister Pro');
    assert.ok(exportJson.profiles.length >= 1, 'Exported profiles count mismatch');
    console.log(`✔ Profiles JSON export verified (${exportJson.total_profiles} profiles)`);

    // Import JSON
    const importRes = await fetch(`${BASE_URL}/profiles/import/json`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${userToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        profiles: [
          {
            profile_name: 'Imported Organic Cotton Baby Rompers',
            category_name: 'Kids Wear',
            sub_category: 'Infant Clothing',
            form_data: {
              product_name: 'Pure Organic Cotton Printed Baby Romper',
              mrp: '699',
              meesho_price: '279'
            }
          }
        ]
      })
    });
    const importJson = await importRes.json();
    assert.strictEqual(importJson.success, true);
    assert.strictEqual(importJson.importedCount, 1);
    console.log('✔ Category profile JSON import verified');

    // 5. Admin Stats & Trial Management
    const statsRes = await fetch(`${BASE_URL}/admin/stats`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const statsJson = await statsRes.json();
    assert.strictEqual(statsJson.success, true);
    assert.ok(statsJson.stats.totalUsers >= 2, 'Total users count mismatch');
    console.log('✔ Admin stats endpoint verified');

    // Admin Extend Trial
    const extendTrialRes = await fetch(`${BASE_URL}/admin/users/${signupJson.user.id}/modify-trial`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${adminToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        additional_days: 14
      })
    });
    const extendTrialJson = await extendTrialRes.json();
    assert.strictEqual(extendTrialRes.status, 200);
    assert.strictEqual(extendTrialJson.success, true);
    console.log('✔ Admin trial extension by 14 days verified');

    // 6. Record Listing Log
    const logRes = await fetch(`${BASE_URL}/logs`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${userToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        profile_id: newProfileId,
        category_name: 'Toys & Baby Care',
        fields_filled_count: 18,
        status: 'success',
        details: { action: 'Full Listing Auto-Filled', timeMs: 420 }
      })
    });
    const logJson = await logRes.json();
    assert.strictEqual(logJson.success, true);
    console.log('✔ Listing execution logging verified');

    console.log('\n====================================================');
    console.log('🎉 ALL BACKEND API & DATABASE TESTS PASSED 100%!');
    console.log('====================================================\n');
  } finally {
    server.close();
    await db.close();
  }
}

runTests().catch(err => {
  console.error('❌ Test Failure:', err);
  process.exit(1);
});
