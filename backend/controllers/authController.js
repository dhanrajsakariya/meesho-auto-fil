const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../models/db');
const { checkSubscriptionStatus } = require('../middleware/subscriptionCheck');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'meesho_secret_key_default';
const TRIAL_DAYS = parseInt(process.env.TRIAL_DAYS || '7', 10);

function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: '30d' }
  );
}

// Sample starter fields for common categories to give immediate value to users
const DEFAULT_CATEGORY_PROFILES = [
  {
    profile_name: 'Men Cotton Casual Shirts (Standard)',
    category_name: 'Clothing',
    sub_category: 'Men / Topwear / Shirts',
    form_data: {
      product_name: 'Premium Cotton Casual Slim Fit Shirt for Men',
      description: 'Upgrade your casual wardrobe with this stylish slim fit pure cotton shirt. Breathable fabric suitable for all day comfort and styling with jeans or trousers.',
      hsn_code: '6205',
      gst_percentage: '5',
      brand: 'Generic',
      fabric: '100% Pure Cotton',
      pattern: 'Solid / Plain',
      sleeve_length: 'Full Sleeves',
      collar: 'Spread Collar',
      fit: 'Slim Fit',
      occasion: 'Casual / Semi-Formal',
      country_of_origin: 'India',
      manufacturer_details: 'Standard Apparel Mills, Tirupur, Tamil Nadu',
      packer_details: 'Standard Apparel Mills, Tirupur, Tamil Nadu',
      mrp: '1299',
      meesho_price: '449',
      wrong_defective_return_price: '419',
      inventory: '100',
      weight_grams: '250',
      package_length: '28',
      package_width: '20',
      package_height: '3',
      sizes: ['M', 'L', 'XL', 'XXL']
    }
  },
  {
    profile_name: 'Wireless Bluetooth Earbuds',
    category_name: 'Electronics',
    sub_category: 'Audio / Wireless Earphones',
    form_data: {
      product_name: 'Wireless Bluetooth Earbuds with Environmental Noise Cancellation',
      description: 'True wireless stereo earbuds with high-definition deep bass, IPX5 water resistance, smart touch controls and up to 30 hours of playback with charging case.',
      hsn_code: '8518',
      gst_percentage: '18',
      brand: 'Generic',
      connectivity_type: 'Bluetooth v5.3',
      battery_backup: '30 Hours',
      charging_time: '1.5 Hours',
      water_resistant: 'Yes (IPX5)',
      mic_present: 'Yes (Dual Mic)',
      country_of_origin: 'India',
      manufacturer_details: 'ElectroTech Solutions Pvt Ltd, Noida, UP',
      packer_details: 'ElectroTech Solutions Pvt Ltd, Noida, UP',
      mrp: '1999',
      meesho_price: '599',
      wrong_defective_return_price: '549',
      inventory: '75',
      weight_grams: '180',
      package_length: '12',
      package_width: '10',
      package_height: '4',
      colors: ['Black', 'White']
    }
  },
  {
    profile_name: 'Stainless Steel Water Bottle (1000ml)',
    category_name: 'Home & Kitchen',
    sub_category: 'Kitchenware / Bottles',
    form_data: {
      product_name: 'Double Walled Insulated Stainless Steel Bottle 1000ml',
      description: 'Food grade rust-free 304 stainless steel vacuum insulated water bottle. Keeps beverages hot for 12 hours and cold for 24 hours. Leak proof cap.',
      hsn_code: '7323',
      gst_percentage: '12',
      brand: 'Generic',
      material: 'Stainless Steel 304',
      capacity: '1000 ml',
      insulation_type: 'Double Wall Vacuum',
      country_of_origin: 'India',
      manufacturer_details: 'Apex Metalware Industries, Ahmedabad, Gujarat',
      packer_details: 'Apex Metalware Industries, Ahmedabad, Gujarat',
      mrp: '999',
      meesho_price: '389',
      wrong_defective_return_price: '359',
      inventory: '150',
      weight_grams: '380',
      package_length: '32',
      package_width: '9',
      package_height: '9',
      colors: ['Silver', 'Matte Black']
    }
  }
];

const authController = {
  // Sign Up
  signup: async (req, res) => {
    try {
      const { full_name, email, phone, password } = req.body;

      if (!full_name || !email || !phone || !password) {
        return res.status(400).json({
          success: false,
          message: 'All fields are required (Full Name, Email, Phone Number, Password)'
        });
      }

      // Basic validations
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address'
        });
      }

      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters long'
        });
      }

      const cleanEmail = email.toLowerCase().trim();
      const existing = await db.queryOne('SELECT id FROM users WHERE email = ?', [cleanEmail]);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email address already exists. Please log in.'
        });
      }

      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      const now = new Date();
      const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

      const result = await db.execute(
        `INSERT INTO users (
          full_name, email, phone, password_hash, role, is_active,
          trial_start_at, trial_ends_at, subscription_status, current_plan_id
        ) VALUES (?, ?, ?, ?, 'user', 1, ?, ?, 'trial', 1)`,
        [
          full_name.trim(),
          cleanEmail,
          phone.trim(),
          passwordHash,
          now.toISOString(),
          trialEnd.toISOString()
        ]
      );

      const newUserId = result.lastInsertRowid;

      const newUser = await db.queryOne(
        'SELECT id, full_name, email, phone, role, is_active, trial_start_at, trial_ends_at, subscription_status, current_plan_id FROM users WHERE id = ?',
        [newUserId]
      );

      const token = generateToken(newUser);
      const subscriptionInfo = await checkSubscriptionStatus(newUser);

      return res.status(201).json({
        success: true,
        message: `Account created successfully! Your ${TRIAL_DAYS}-day free trial has been activated.`,
        token,
        user: {
          id: newUser.id,
          fullName: newUser.full_name,
          email: newUser.email,
          phone: newUser.phone,
          role: newUser.role
        },
        subscription: subscriptionInfo
      });
    } catch (error) {
      console.error('Signup Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Server error during signup. Please try again.'
      });
    }
  },

  // Login
  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Email and password are required'
        });
      }

      const cleanEmail = email.toLowerCase().trim();
      const user = await db.queryOne(
        'SELECT id, full_name, email, phone, password_hash, role, is_active, trial_start_at, trial_ends_at, subscription_status, current_plan_id, subscription_expires_at FROM users WHERE email = ?',
        [cleanEmail]
      );

      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password'
        });
      }

      if (user.is_active !== 1) {
        return res.status(403).json({
          success: false,
          message: 'Your account has been deactivated by administrator.'
        });
      }

      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password'
        });
      }

      const token = generateToken(user);
      const subscriptionInfo = await checkSubscriptionStatus(user);

      return res.json({
        success: true,
        message: 'Logged in successfully',
        token,
        user: {
          id: user.id,
          fullName: user.full_name,
          email: user.email,
          phone: user.phone,
          role: user.role
        },
        subscription: subscriptionInfo
      });
    } catch (error) {
      console.error('Login Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Server error during login. Please try again.'
      });
    }
  },

  // Get current user profile & live subscription status
  me: async (req, res) => {
    try {
      const subscriptionInfo = await checkSubscriptionStatus(req.user);
      const plan = req.user.current_plan_id
        ? await db.queryOne('SELECT id, name, slug, price, currency, duration_days FROM plans WHERE id = ?', [req.user.current_plan_id])
        : null;

      return res.json({
        success: true,
        user: {
          id: req.user.id,
          fullName: req.user.full_name,
          email: req.user.email,
          phone: req.user.phone,
          role: req.user.role
        },
        subscription: subscriptionInfo,
        plan
      });
    } catch (error) {
      console.error('Get Current User Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch user profile'
      });
    }
  }
};

module.exports = authController;
