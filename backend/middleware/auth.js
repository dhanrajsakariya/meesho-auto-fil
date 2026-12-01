const jwt = require('jsonwebtoken');
const db = require('../models/db');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'meesho_secret_key_default';

async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers['authorization'] || req.headers['Authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication token is missing or invalid'
      });
    }

    const token = authHeader.split(' ')[1];
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired session token. Please log in again.'
      });
    }

    const user = await db.queryOne('SELECT id, full_name, email, phone, role, is_active, trial_start_at, trial_ends_at, subscription_status, current_plan_id, subscription_expires_at FROM users WHERE id = ?', [decoded.id]);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account not found'
      });
    }

    if (user.is_active !== 1) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated by administrator. Please contact support.'
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Auth Middleware Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error in authentication'
    });
  }
}

module.exports = authMiddleware;
