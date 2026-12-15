const pool = require("../config/db.js");

const DEFAULT_SETTINGS = [
  ["school_name", "Soho Academy", "general", "School name displayed throughout the system", "string", true],
  ["school_address", "", "general", "School physical address", "string", true],
  ["school_phone", "", "general", "School contact phone number", "string", true],
  ["school_email", "admin@soho.academy", "general", "School main email address", "string", true],
  ["academic_year_start", "2026-01-01", "academic", "Start date of current academic year", "string", false],
  ["academic_year_end", "2026-12-31", "academic", "End date of current academic year", "string", false],
  ["trip_generation_time", "03:00", "operations", "Time for daily trip generation (HH:MM)", "string", false],
  ["max_trip_capacity", "50", "operations", "Maximum students per trip", "number", false],
  ["fuel_price_per_liter", "150", "financial", "Current fuel price per liter (KES)", "number", false],
  ["maintenance_budget_monthly", "50000", "financial", "Monthly maintenance budget (KES)", "number", false],
  ["notification_sms_enabled", "false", "notifications", "Enable SMS notifications", "boolean", false],
  ["notification_email_enabled", "true", "notifications", "Enable email notifications", "boolean", false],
  ["require_maintenance_approval", "true", "maintenance", "Require approval for maintenance requests", "boolean", false],
  ["auto_approve_small_maintenance", "false", "maintenance", "Auto-approve maintenance below threshold", "boolean", false],
  ["small_maintenance_threshold", "5000", "maintenance", "Amount threshold for auto-approval (KES)", "number", false],
];

const getSettings = async (req, res) => {
  try {
    const { category } = req.query;

    await pool.query(
      `INSERT IGNORE INTO settings (setting_key, setting_value, category, description, data_type, is_public)
       VALUES ?`,
      [DEFAULT_SETTINGS]
    );
    
    let query = `SELECT * FROM settings`;
    const params = [];
    
    if (category) {
      query += ` WHERE category = ?`;
      params.push(category);
    }
    
    query += ` ORDER BY category, setting_key`;
    
    const [settings] = await pool.query(query, params);
    
    return res.status(200).json({
      success: true,
      message: "Settings retrieved successfully.",
      data: {
        settings,
      },
    });
  } catch (error) {
    console.error("Get settings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch settings.",
    });
  }
};

const updateSetting = async (req, res) => {
  try {
    const { settingKey, settingValue } = req.body;
    const userId = req.user.sub;
    
    if (!settingKey || settingValue === undefined) {
      return res.status(400).json({
        success: false,
        message: "Setting key and value are required.",
      });
    }
    
    const [result] = await pool.query(
      `UPDATE settings 
       SET setting_value = ?, updated_by_user_id = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE setting_key = ?`,
      [settingValue, userId, settingKey]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Setting not found.",
      });
    }
    
    return res.status(200).json({
      success: true,
      message: "Setting updated successfully.",
    });
  } catch (error) {
    console.error("Update setting error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update setting.",
    });
  }
};

const updateMultipleSettings = async (req, res) => {
  try {
    const { settings } = req.body;
    const userId = req.user.sub;
    
    if (!Array.isArray(settings) || settings.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Settings array is required.",
      });
    }
    
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();
      
      for (const setting of settings) {
        const { settingKey, settingValue } = setting;
        
        await connection.query(
          `UPDATE settings 
           SET setting_value = ?, updated_by_user_id = ?, updated_at = CURRENT_TIMESTAMP 
           WHERE setting_key = ?`,
          [settingValue, userId, settingKey]
        );
      }
      
      await connection.commit();
      
      return res.status(200).json({
        success: true,
        message: "Settings updated successfully.",
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Update multiple settings error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update settings.",
    });
  }
};

module.exports = {
  getSettings,
  updateSetting,
  updateMultipleSettings,
};
