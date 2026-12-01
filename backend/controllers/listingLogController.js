const db = require('../models/db');

const listingLogController = {
  // Record a completed or partial listing run
  recordLog: async (req, res) => {
    try {
      const { profile_id, category_name, fields_filled_count, status, details } = req.body;

      const detailsStr = typeof details === 'string' ? details : JSON.stringify(details || {});

      const result = await db.execute(
        `INSERT INTO listing_logs (user_id, profile_id, category_name, fields_filled_count, status, details)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [req.user.id, profile_id || null, category_name || 'General', fields_filled_count || 0, status || 'success', detailsStr]
      );

      return res.status(201).json({
        success: true,
        logId: result.lastInsertRowid
      });
    } catch (error) {
      console.error('Record Log Error:', error);
      return res.status(500).json({ success: false, message: 'Failed to record listing log' });
    }
  },

  // Get user's listing history
  getLogs: async (req, res) => {
    try {
      const rawLogs = await db.queryAll(
        `SELECT l.*, cp.profile_name
         FROM listing_logs l
         LEFT JOIN category_profiles cp ON l.profile_id = cp.id
         WHERE l.user_id = ?
         ORDER BY l.created_at DESC
         LIMIT 50`,
        [req.user.id]
      );
      const logs = rawLogs.map(l => {
        try {
          l.details = JSON.parse(l.details);
        } catch (e) {
          l.details = {};
        }
        return l;
      });

      return res.json({
        success: true,
        logs
      });
    } catch (error) {
      console.error('Get Logs Error:', error);
      return res.status(500).json({ success: false, message: 'Failed to retrieve logs' });
    }
  }
};

module.exports = listingLogController;
