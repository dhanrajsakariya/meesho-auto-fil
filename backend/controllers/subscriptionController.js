const db = require('../models/db');
const { checkSubscriptionStatus } = require('../middleware/subscriptionCheck');

const subscriptionController = {
  // Get live subscription status
  getStatus: async (req, res) => {
    try {
      const status = await checkSubscriptionStatus(req.user);
      const plan = req.user.current_plan_id
        ? await db.queryOne('SELECT * FROM plans WHERE id = ?', [req.user.current_plan_id])
        : null;

      return res.json({
        success: true,
        subscription: status,
        plan
      });
    } catch (error) {
      console.error('Subscription Status Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve subscription status'
      });
    }
  },

  // Get all active public plans
  getPlans: async (req, res) => {
    try {
      const rawPlans = await db.queryAll('SELECT * FROM plans WHERE is_active = 1 ORDER BY price ASC');
      const plans = rawPlans.map(p => {
        let features = [];
        try {
          features = JSON.parse(p.features);
        } catch (e) {
          features = [];
        }
        return {
          ...p,
          features
        };
      });

      return res.json({
        success: true,
        plans
      });
    } catch (error) {
      console.error('Get Plans Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve subscription plans'
      });
    }
  },

  // Process / record a subscription payment (supports Razorpay / UPI / Cards)
  processPayment: async (req, res) => {
    try {
      const { plan_id, payment_method, transaction_id, notes } = req.body;

      if (!plan_id) {
        return res.status(400).json({
          success: false,
          message: 'Plan ID is required'
        });
      }

      const plan = await db.queryOne('SELECT * FROM plans WHERE id = ? AND is_active = 1', [plan_id]);
      if (!plan) {
        return res.status(404).json({
          success: false,
          message: 'Subscription plan not found'
        });
      }

      const txId = transaction_id || `TXN_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      const method = payment_method || 'UPI';

      // Record payment
      const paymentResult = await db.execute(
        `INSERT INTO payments (user_id, plan_id, amount, currency, payment_method, transaction_id, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'completed', ?)`,
        [req.user.id, plan.id, plan.price, plan.currency, method, txId, notes || 'User subscription upgrade']
      );

      // Calculate new expiration date
      const now = new Date();
      // If user has an active non-expired subscription, extend from the current expiration date
      let baseDate = now;
      if (req.user.subscription_status === 'active' && req.user.subscription_expires_at) {
        const currentExp = new Date(req.user.subscription_expires_at);
        if (currentExp > now) {
          baseDate = currentExp;
        }
      }

      const newExpiry = new Date(baseDate.getTime() + plan.duration_days * 24 * 60 * 60 * 1000);

      // Update user subscription
      await db.execute(
        `UPDATE users
         SET subscription_status = 'active', current_plan_id = ?, subscription_expires_at = ?, updated_at = ?
         WHERE id = ?`,
        [plan.id, newExpiry.toISOString(), now.toISOString().slice(0, 19).replace('T', ' '), req.user.id]
      );

      return res.json({
        success: true,
        message: `Congratulations! Your subscription to ${plan.name} has been activated until ${newExpiry.toLocaleDateString()}.`,
        paymentId: paymentResult.lastInsertRowid,
        transactionId: txId,
        newExpiry: newExpiry.toISOString(),
        plan: plan.name
      });
    } catch (error) {
      console.error('Process Payment Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to process subscription payment'
      });
    }
  },

  // Payment history for user
  getPaymentHistory: async (req, res) => {
    try {
      const history = await db.queryAll(
        `SELECT p.id, p.amount, p.currency, p.payment_method, p.transaction_id, p.status, p.notes, p.created_at, pl.name as plan_name, pl.duration_days
         FROM payments p
         LEFT JOIN plans pl ON p.plan_id = pl.id
         WHERE p.user_id = ?
         ORDER BY p.created_at DESC`,
        [req.user.id]
      );

      return res.json({
        success: true,
        history
      });
    } catch (error) {
      console.error('Payment History Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve payment history'
      });
    }
  }
};

module.exports = subscriptionController;
