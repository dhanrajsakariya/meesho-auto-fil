const db = require('../models/db');
const { checkSubscriptionStatus } = require('../middleware/subscriptionCheck');

const adminController = {
  // Dashboard statistics
  getStats: async (req, res) => {
    try {
      const totalUsers = (await db.queryOne("SELECT COUNT(*) as count FROM users WHERE role != 'admin'")).count;
      const activeUsers = (await db.queryOne("SELECT COUNT(*) as count FROM users WHERE is_active = 1 AND role != 'admin'")).count;
      const deactivatedUsers = (await db.queryOne("SELECT COUNT(*) as count FROM users WHERE is_active = 0")).count;

      const trialUsers = (await db.queryOne("SELECT COUNT(*) as count FROM users WHERE subscription_status = 'trial' AND role != 'admin'")).count;
      const paidUsers = (await db.queryOne("SELECT COUNT(*) as count FROM users WHERE subscription_status = 'active' AND role != 'admin'")).count;
      const expiredUsers = (await db.queryOne("SELECT COUNT(*) as count FROM users WHERE subscription_status = 'expired' AND role != 'admin'")).count;

      const totalRevenue = (await db.queryOne("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'completed'")).total;
      const totalProfiles = (await db.queryOne("SELECT COUNT(*) as count FROM category_profiles")).count;
      const totalListingsLogged = (await db.queryOne("SELECT COUNT(*) as count FROM listing_logs")).count;

      const recentSignups = await db.queryAll(
        "SELECT id, full_name, email, phone, role, is_active, subscription_status, trial_ends_at, created_at FROM users WHERE role != 'admin' ORDER BY created_at DESC LIMIT 5"
      );

      return res.json({
        success: true,
        stats: {
          totalUsers,
          activeUsers,
          deactivatedUsers,
          trialUsers,
          paidUsers,
          expiredUsers,
          totalRevenue,
          totalProfiles,
          totalListingsLogged
        },
        recentSignups
      });
    } catch (error) {
      console.error('Admin Stats Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve administrative statistics'
      });
    }
  },

  // List users with search, filter, pagination
  getUsers: async (req, res) => {
    try {
      const { search, status, page = 1, limit = 50 } = req.query;
      let sql = `
        SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active,
               u.trial_start_at, u.trial_ends_at, u.subscription_status,
               u.subscription_expires_at, u.created_at, u.updated_at,
               p.name as plan_name,
               (SELECT COUNT(*) FROM category_profiles cp WHERE cp.user_id = u.id) as profile_count,
               (SELECT COUNT(*) FROM listing_logs ll WHERE ll.user_id = u.id) as listing_count
        FROM users u
        LEFT JOIN plans p ON u.current_plan_id = p.id
        WHERE 1=1
      `;
      const params = [];

      if (search) {
        sql += ' AND (u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)';
        const queryTerm = `%${search.trim()}%`;
        params.push(queryTerm, queryTerm, queryTerm);
      }

      if (status) {
        sql += ' AND u.subscription_status = ?';
        params.push(status);
      }

      sql += ' ORDER BY u.created_at DESC';

      const rawUsers = await db.queryAll(sql, params);
      const users = await Promise.all(rawUsers.map(async u => {
        // live status calculation
        const liveStatus = await checkSubscriptionStatus(u);
        return {
          ...u,
          liveStatus
        };
      }));

      return res.json({
        success: true,
        count: users.length,
        users
      });
    } catch (error) {
      console.error('Admin Get Users Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve users list'
      });
    }
  },

  // Get specific user full details
  getUserById: async (req, res) => {
    try {
      const { id } = req.params;
      const user = await db.queryOne(
        `SELECT u.*, p.name as plan_name
         FROM users u
         LEFT JOIN plans p ON u.current_plan_id = p.id
         WHERE u.id = ?`,
        [id]
      );

      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }

      delete user.password_hash;

      const rawProfiles = await db.queryAll('SELECT * FROM category_profiles WHERE user_id = ? ORDER BY created_at DESC', [id]);
      const profiles = rawProfiles.map(p => {
        try {
          p.form_data = JSON.parse(p.form_data);
        } catch (e) {
          p.form_data = {};
        }
        return p;
      });

      const payments = await db.queryAll('SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC', [id]);
      const logs = await db.queryAll('SELECT * FROM listing_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', [id]);

      return res.json({
        success: true,
        user,
        liveStatus: await checkSubscriptionStatus(user),
        profiles,
        payments,
        logs
      });
    } catch (error) {
      console.error('Admin Get User Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve user details'
      });
    }
  },

  // Toggle user active status (activate/deactivate)
  toggleUserStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { is_active } = req.body;

      const user = await db.queryOne('SELECT id, email, role FROM users WHERE id = ?', [id]);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      if (user.role === 'admin') {
        return res.status(400).json({ success: false, message: 'Cannot deactivate an administrator account' });
      }

      const newStatus = is_active ? 1 : 0;
      await db.execute('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?', [newStatus, new Date().toISOString().slice(0, 19).replace('T', ' '), id]);

      return res.json({
        success: true,
        message: `User account has been ${newStatus === 1 ? 'activated' : 'deactivated'} successfully.`
      });
    } catch (error) {
      console.error('Toggle User Status Error:', error);
      return res.status(500).json({ success: false, message: 'Failed to change user status' });
    }
  },

  // Extend or modify trial period
  modifyTrial: async (req, res) => {
    try {
      const { id } = req.params;
      const { additional_days, custom_trial_end_date } = req.body;

      const user = await db.queryOne('SELECT * FROM users WHERE id = ?', [id]);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      let newTrialEnd;
      if (custom_trial_end_date) {
        newTrialEnd = new Date(custom_trial_end_date);
      } else if (additional_days) {
        const days = parseInt(additional_days, 10);
        // If current trial end is still in future, extend from that date; else extend from now
        const currentEnd = new Date(user.trial_ends_at);
        const base = currentEnd > new Date() ? currentEnd : new Date();
        newTrialEnd = new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
      } else {
        return res.status(400).json({
          success: false,
          message: 'Please provide either additional_days (number) or custom_trial_end_date'
        });
      }

      await db.execute(
        `UPDATE users
         SET trial_ends_at = ?, subscription_status = 'trial', updated_at = ?
         WHERE id = ?`,
        [newTrialEnd.toISOString(), new Date().toISOString().slice(0, 19).replace('T', ' '), id]
      );

      return res.json({
        success: true,
        message: `Trial period successfully updated. New trial expiration: ${newTrialEnd.toLocaleString()}`,
        trialEndsAt: newTrialEnd.toISOString()
      });
    } catch (error) {
      console.error('Modify Trial Error:', error);
      return res.status(500).json({ success: false, message: 'Failed to modify trial period' });
    }
  },

  // Modify subscription (status, plan, expiration date)
  modifySubscription: async (req, res) => {
    try {
      const { id } = req.params;
      const { subscription_status, plan_id, custom_expires_at, add_days } = req.body;

      const user = await db.queryOne('SELECT * FROM users WHERE id = ?', [id]);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      let newStatus = subscription_status || user.subscription_status;
      let newPlanId = plan_id || user.current_plan_id;
      let newExpiresAt = user.subscription_expires_at;

      if (custom_expires_at) {
        newExpiresAt = new Date(custom_expires_at).toISOString();
      } else if (add_days) {
        const days = parseInt(add_days, 10);
        const currentExp = user.subscription_expires_at ? new Date(user.subscription_expires_at) : new Date();
        const base = currentExp > new Date() ? currentExp : new Date();
        newExpiresAt = new Date(base.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
      }

      await db.execute(
        `UPDATE users
         SET subscription_status = ?, current_plan_id = ?, subscription_expires_at = ?, updated_at = ?
         WHERE id = ?`,
        [newStatus, newPlanId, newExpiresAt, new Date().toISOString().slice(0, 19).replace('T', ' '), id]
      );

      return res.json({
        success: true,
        message: 'Subscription updated successfully',
        subscription: {
          status: newStatus,
          planId: newPlanId,
          expiresAt: newExpiresAt
        }
      });
    } catch (error) {
      console.error('Modify Subscription Error:', error);
      return res.status(500).json({ success: false, message: 'Failed to modify user subscription' });
    }
  },

  // Manage plans (Admin can create, update plans)
  getAllPlans: async (req, res) => {
    try {
      const plans = await db.queryAll('SELECT * FROM plans ORDER BY id ASC');
      return res.json({ success: true, plans });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to get plans' });
    }
  },

  updatePlan: async (req, res) => {
    try {
      const { id } = req.params;
      const { name, price, duration_days, description, features, is_active } = req.body;

      const featStr = typeof features === 'string' ? features : JSON.stringify(features || []);
      await db.execute(
        `UPDATE plans
         SET name = ?, price = ?, duration_days = ?, description = ?, features = ?, is_active = ?
         WHERE id = ?`,
        [name, price, duration_days, description, featStr, is_active ? 1 : 0, id]
      );

      return res.json({ success: true, message: 'Plan updated successfully' });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to update plan' });
    }
  },

  // View all payments
  getAllPayments: async (req, res) => {
    try {
      const payments = await db.queryAll(`
        SELECT p.*, u.full_name as user_name, u.email as user_email, pl.name as plan_name
        FROM payments p
        JOIN users u ON p.user_id = u.id
        LEFT JOIN plans pl ON p.plan_id = pl.id
        ORDER BY p.created_at DESC
      `);

      return res.json({ success: true, payments });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Failed to retrieve payments' });
    }
  }
};

module.exports = adminController;
