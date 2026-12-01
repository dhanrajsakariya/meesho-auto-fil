const db = require('../models/db');

const profileController = {
  // Get all category profiles for authenticated user
  getAll: async (req, res) => {
    try {
      const { category } = req.query;
      let sql = 'SELECT id, user_id, profile_name, category_name, sub_category, form_data, is_default, created_at, updated_at FROM category_profiles WHERE user_id = ?';
      const params = [req.user.id];

      if (category) {
        sql += ' AND LOWER(category_name) = LOWER(?)';
        params.push(category);
      }

      sql += ' ORDER BY updated_at DESC';

      const rows = await db.queryAll(sql, params);
      const profiles = rows.map(p => {
        let parsedData = {};
        try {
          parsedData = JSON.parse(p.form_data);
        } catch (e) {
          parsedData = {};
        }
        return {
          ...p,
          form_data: parsedData
        };
      });

      return res.json({
        success: true,
        count: profiles.length,
        profiles
      });
    } catch (error) {
      console.error('Get Profiles Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve category profiles'
      });
    }
  },

  // Get single profile by ID
  getById: async (req, res) => {
    try {
      const { id } = req.params;
      const profile = await db.queryOne(
        'SELECT id, user_id, profile_name, category_name, sub_category, form_data, is_default, created_at, updated_at FROM category_profiles WHERE id = ? AND user_id = ?',
        [id, req.user.id]
      );

      if (!profile) {
        return res.status(404).json({
          success: false,
          message: 'Profile not found'
        });
      }

      try {
        profile.form_data = JSON.parse(profile.form_data);
      } catch (e) {
        profile.form_data = {};
      }

      return res.json({
        success: true,
        profile
      });
    } catch (error) {
      console.error('Get Profile By Id Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve profile'
      });
    }
  },

  // Create new category profile
  create: async (req, res) => {
    try {
      const { profile_name, category_name, sub_category, form_data, is_default } = req.body;

      if (!profile_name || !form_data) {
        return res.status(400).json({
          success: false,
          message: 'Profile name and form data configuration are required'
        });
      }

      const cleanCat = (category_name || 'Product Profile').trim();
      const stringifiedData = typeof form_data === 'string' ? form_data : JSON.stringify(form_data);
      const isDef = is_default ? 1 : 0;

      if (isDef === 1) {
        // unset previous default
        await db.execute('UPDATE category_profiles SET is_default = 0 WHERE user_id = ? AND category_name = ?', [req.user.id, cleanCat]);
      }

      const result = await db.execute(
        `INSERT INTO category_profiles (user_id, profile_name, category_name, sub_category, form_data, is_default)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [req.user.id, profile_name.trim(), cleanCat, (sub_category || '').trim(), stringifiedData, isDef]
      );

      return res.status(201).json({
        success: true,
        message: 'Category profile created successfully',
        profileId: result.lastInsertRowid
      });
    } catch (error) {
      console.error('Create Profile Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to create category profile'
      });
    }
  },

  // Update existing profile
  update: async (req, res) => {
    try {
      const { id } = req.params;
      const { profile_name, category_name, sub_category, form_data, is_default } = req.body;

      const existing = await db.queryOne('SELECT id FROM category_profiles WHERE id = ? AND user_id = ?', [id, req.user.id]);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Profile not found'
        });
      }

      const stringifiedData = typeof form_data === 'string' ? form_data : JSON.stringify(form_data);
      const isDef = is_default ? 1 : 0;
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

      await db.execute(
        `UPDATE category_profiles
         SET profile_name = ?, category_name = ?, sub_category = ?, form_data = ?, is_default = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
        [profile_name.trim(), (category_name || 'Product Profile').trim(), (sub_category || '').trim(), stringifiedData, isDef, now, id, req.user.id]
      );

      return res.json({
        success: true,
        message: 'Category profile updated successfully'
      });
    } catch (error) {
      console.error('Update Profile Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to update category profile'
      });
    }
  },

  // Delete profile
  delete: async (req, res) => {
    try {
      const { id } = req.params;
      const existing = await db.queryOne('SELECT id FROM category_profiles WHERE id = ? AND user_id = ?', [id, req.user.id]);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Profile not found'
        });
      }

      await db.execute('DELETE FROM category_profiles WHERE id = ? AND user_id = ?', [id, req.user.id]);

      return res.json({
        success: true,
        message: 'Category profile deleted successfully'
      });
    } catch (error) {
      console.error('Delete Profile Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to delete category profile'
      });
    }
  },

  // Duplicate an existing profile
  duplicate: async (req, res) => {
    try {
      const { id } = req.params;
      const original = await db.queryOne('SELECT * FROM category_profiles WHERE id = ? AND user_id = ?', [id, req.user.id]);
      if (!original) {
        return res.status(404).json({
          success: false,
          message: 'Profile not found'
        });
      }

      const newName = `${original.profile_name} (Copy)`;
      const result = await db.execute(
        `INSERT INTO category_profiles (user_id, profile_name, category_name, sub_category, form_data, is_default)
         VALUES (?, ?, ?, ?, ?, 0)`,
        [req.user.id, newName, original.category_name, original.sub_category, original.form_data]
      );

      return res.status(201).json({
        success: true,
        message: 'Profile duplicated successfully',
        profileId: result.lastInsertRowid
      });
    } catch (error) {
      console.error('Duplicate Profile Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to duplicate profile'
      });
    }
  },

  // Export profiles as clean JSON payload
  exportJson: async (req, res) => {
    try {
      const { profile_ids } = req.query; // optional comma-separated list of IDs
      let sql = 'SELECT profile_name, category_name, sub_category, form_data, is_default FROM category_profiles WHERE user_id = ?';
      const params = [req.user.id];

      if (profile_ids) {
        const idList = profile_ids.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
        if (idList.length > 0) {
          const placeholders = idList.map(() => '?').join(',');
          sql += ` AND id IN (${placeholders})`;
          params.push(...idList);
        }
      }

      const rawRows = await db.queryAll(sql, params);
      const rows = rawRows.map(r => {
        let parsed = {};
        try {
          parsed = JSON.parse(r.form_data);
        } catch (e) {
          parsed = {};
        }
        return {
          profile_name: r.profile_name,
          category_name: r.category_name,
          sub_category: r.sub_category,
          form_data: parsed,
          is_default: r.is_default === 1
        };
      });

      const exportPayload = {
        app: 'Meesho Auto-Lister Pro',
        version: '1.0.0',
        exported_at: new Date().toISOString(),
        exported_by: req.user.email,
        total_profiles: rows.length,
        profiles: rows
      };

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="meesho_profiles_export_${Date.now()}.json"`);
      return res.json(exportPayload);
    } catch (error) {
      console.error('Export Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to export profiles'
      });
    }
  },

  // Import JSON profiles and save to user's account
  importJson: async (req, res) => {
    try {
      const { profiles, app } = req.body;

      if (!profiles || !Array.isArray(profiles) || profiles.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid import format. Expected an array of category profiles.'
        });
      }

      let importedCount = 0;
      for (const item of profiles) {
        if (!item.profile_name || !item.category_name || !item.form_data) {
          continue; // skip invalid records
        }

        const stringified = typeof item.form_data === 'string'
          ? item.form_data
          : JSON.stringify(item.form_data);

        await db.execute(
          `INSERT INTO category_profiles (user_id, profile_name, category_name, sub_category, form_data, is_default)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            req.user.id,
            item.profile_name.trim(),
            item.category_name.trim(),
            (item.sub_category || '').trim(),
            stringified,
            item.is_default ? 1 : 0
          ]
        );
        importedCount++;
      }

      return res.json({
        success: true,
        message: `Successfully imported ${importedCount} category profile(s)`,
        importedCount
      });
    } catch (error) {
      console.error('Import Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to import category profiles'
      });
    }
  }
};

module.exports = profileController;
