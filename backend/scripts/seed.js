const bcrypt = require('bcryptjs');
const db = require('../models/db');
require('dotenv').config();

async function runSeed() {
  console.log(`--- Starting Database Seeding (${db.type.toUpperCase()}) ---`);
  await db.init();

  // 1. Seed Plans
  const plans = [
    {
      name: 'Free Trial',
      slug: 'trial',
      price: 0,
      currency: 'INR',
      duration_days: 7,
      description: '7-day full access free trial with all features enabled',
      features: [
        'Full Meesho Form Scanner',
        'Unlimited Category Profiles',
        '1-Click Auto Fill Engine',
        'JSON Profile Import & Export',
        'Full 7 Days Access'
      ]
    },
    {
      name: 'Pro Monthly',
      slug: 'pro_monthly',
      price: 799,
      currency: 'INR',
      duration_days: 30,
      description: 'Best for active Meesho sellers adding regular catalogs',
      features: [
        'Unlimited Product Listings',
        'Unlimited Category Profiles',
        'Priority Form Detection Updates',
        'JSON Import & Export Backup',
        'Standard Email & WhatsApp Support'
      ]
    },
    {
      name: 'Pro Quarterly',
      slug: 'pro_quarterly',
      price: 1999,
      currency: 'INR',
      duration_days: 90,
      description: 'Save 17% with 3-month continuous automation',
      features: [
        'All Pro Monthly Features',
        '3 Months Full Access',
        'Bulk Profile Duplication',
        'Priority Form Field Mapping',
        'VIP WhatsApp Support'
      ]
    },
    {
      name: 'Annual Enterprise',
      slug: 'annual_enterprise',
      price: 5999,
      currency: 'INR',
      duration_days: 365,
      description: 'Maximum value: 37% off annual listing automation',
      features: [
        'All Pro Features Included',
        '365 Days Uninterrupted Listing',
        'Multi-Seller Account Profiles',
        'Custom Field Rule Configurations',
        'Dedicated Technical Account Manager'
      ]
    }
  ];

  for (const p of plans) {
    const existing = await db.queryOne('SELECT id FROM plans WHERE slug = ?', [p.slug]);
    if (!existing) {
      await db.execute(
        `INSERT INTO plans (name, slug, price, currency, duration_days, description, features, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [p.name, p.slug, p.price, p.currency, p.duration_days, p.description, JSON.stringify(p.features)]
      );
      console.log(`Plan created: ${p.name}`);
    }
  }

  // 2. Seed Admin User
  const adminEmail = process.env.ADMIN_DEFAULT_EMAIL || 'admin@meeshoautofill.com';
  const adminPass = process.env.ADMIN_DEFAULT_PASSWORD || 'Admin@123456';
  const existingAdmin = await db.queryOne('SELECT id FROM users WHERE email = ?', [adminEmail]);

  if (!existingAdmin) {
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(adminPass, salt);
    const now = new Date();
    const farFuture = new Date(now.getTime() + 3650 * 24 * 60 * 60 * 1000); // 10 years

    await db.execute(
      `INSERT INTO users (
        full_name, email, phone, password_hash, role, is_active,
        trial_start_at, trial_ends_at, subscription_status, current_plan_id, subscription_expires_at
      ) VALUES (?, ?, ?, ?, 'admin', 1, ?, ?, 'active', 4, ?)`,
      [
        'Meesho Auto-Lister Administrator',
        adminEmail,
        '+919876543210',
        hash,
        now.toISOString(),
        farFuture.toISOString(),
        farFuture.toISOString()
      ]
    );
    console.log(`Administrator created: ${adminEmail} (password: ${adminPass})`);
  }

  // 3. Seed Demo Seller User with Active 7-Day Trial
  const demoEmail = 'seller@example.com';
  const existingDemo = await db.queryOne('SELECT id FROM users WHERE email = ?', [demoEmail]);

  if (!existingDemo) {
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash('Seller@123456', salt);
    const now = new Date();
    const trialEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const res = await db.execute(
      `INSERT INTO users (
        full_name, email, phone, password_hash, role, is_active,
        trial_start_at, trial_ends_at, subscription_status, current_plan_id
      ) VALUES (?, ?, ?, ?, 'user', 1, ?, ?, 'trial', 1)`,
      [
        'Rajesh Kumar (Surat Textiles)',
        demoEmail,
        '+919825012345',
        hash,
        now.toISOString(),
        trialEnd.toISOString()
      ]
    );

    const demoUserId = res.lastInsertRowid;
    console.log(`Demo seller created: ${demoEmail} (password: Seller@123456) with 7-day trial`);

    // Sample category profiles for demo user
    const sampleProfiles = [
      {
        profile_name: 'Cotton Sarees & Ethnic Wear',
        category_name: 'Clothing',
        sub_category: 'Women / Ethnic Wear / Sarees',
        form_data: {
          product_name: 'Traditional Handloom Pure Cotton Saree with Blouse Piece',
          description: 'Graceful daily and festive wear cotton saree with woven zari border. Breathable natural yarn weave. Includes unstitched blouse piece.',
          hsn_code: '5208',
          gst_percentage: '5',
          brand: 'Generic',
          saree_fabric: 'Pure Cotton',
          blouse_fabric: 'Cotton Blend',
          pattern: 'Zari Border Woven',
          saree_length: '5.5 Meters',
          blouse_length: '0.8 Meters',
          occasion: 'Festive / Casual / Daily',
          country_of_origin: 'India',
          manufacturer_details: 'Surat Handloom Weavers Co., Surat, Gujarat',
          packer_details: 'Surat Handloom Weavers Co., Surat, Gujarat',
          mrp: '1499',
          meesho_price: '499',
          wrong_defective_return_price: '469',
          inventory: '200',
          weight_grams: '450',
          package_length: '32',
          package_width: '24',
          package_height: '4'
        }
      },
      {
        profile_name: 'Smart Watches & Fitness Bands',
        category_name: 'Electronics',
        sub_category: 'Wearable Technology / Smartwatches',
        form_data: {
          product_name: 'Full Touch Screen Bluetooth Calling Smartwatch with SpO2 and HR Monitor',
          description: '1.83 inch HD display smartwatch with Bluetooth calling, 120+ sports modes, AI voice assistant, 7-day battery life, IP68 water resistance.',
          hsn_code: '8517',
          gst_percentage: '18',
          brand: 'Generic',
          display_size: '1.83 Inch HD',
          dial_shape: 'Square',
          strap_material: 'Silicone',
          water_resistance_rating: 'IP68',
          battery_capacity: '280 mAh',
          country_of_origin: 'India',
          manufacturer_details: 'NextGen Electronics, Bengaluru, Karnataka',
          packer_details: 'NextGen Electronics, Bengaluru, Karnataka',
          mrp: '3999',
          meesho_price: '999',
          wrong_defective_return_price: '929',
          inventory: '80',
          weight_grams: '210',
          package_length: '14',
          package_width: '11',
          package_height: '5'
        }
      },
      {
        profile_name: 'Non-Stick Cookware Kadai (3L)',
        category_name: 'Home & Kitchen',
        sub_category: 'Cookware / Kadais & Woks',
        form_data: {
          product_name: 'Heavy Gauge 3 Layer Non-Stick Deep Kadai with Glass Lid (3 Litre)',
          description: 'Durable induction and gas compatible non-stick deep frying kadai with cool touch bakelite handles and tempered glass lid with steam vent.',
          hsn_code: '7615',
          gst_percentage: '12',
          brand: 'Generic',
          material: 'Aluminium Non-Stick',
          capacity: '3 Litres',
          lid_included: 'Yes (Glass Lid)',
          induction_compatible: 'Yes',
          dishwasher_safe: 'Yes',
          country_of_origin: 'India',
          manufacturer_details: 'KitchenCraft Appliances, Rajkot, Gujarat',
          packer_details: 'KitchenCraft Appliances, Rajkot, Gujarat',
          mrp: '1699',
          meesho_price: '649',
          wrong_defective_return_price: '599',
          inventory: '120',
          weight_grams: '950',
          package_length: '30',
          package_width: '30',
          package_height: '12'
        }
      }
    ];

    for (const sp of sampleProfiles) {
      await db.execute(
        `INSERT INTO category_profiles (user_id, profile_name, category_name, sub_category, form_data, is_default)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [demoUserId, sp.profile_name, sp.category_name, sp.sub_category, JSON.stringify(sp.form_data)]
      );
    }
    console.log(`Sample profiles inserted for demo seller.`);
  }

  console.log('--- Database Seeding Completed Successfully ---');
  await db.close();
}

runSeed().catch(err => {
  console.error('Seed Error:', err);
  process.exit(1);
});
