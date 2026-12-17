const pool = require("../config/db.js");
const { listComplianceExpiryAlerts } = require("../services/complianceDocument.service.js");

const getComplianceExpiryAlerts = async (req, res) => {
  try {
    const createdByUserId = req.user?.role === "Driver" ? Number(req.user.sub) : null;
    const documents = await listComplianceExpiryAlerts({ createdByUserId });
    return res.status(200).json({
      success: true,
      message: "Compliance expiry alerts retrieved successfully.",
      data: {
        documents,
        warningCount: documents.filter((document) => document.urgency === "warning").length,
      },
    });
  } catch (error) {
    console.error("Get compliance expiry alerts error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch compliance expiry alerts.",
    });
  }
};

const getOperationalReports = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const tripDateFilter = startDate && endDate ? ` AND tm.departure_time BETWEEN ? AND ?` : '';
    const tripParams = startDate && endDate ? [startDate, `${endDate} 23:59:59`] : [];
    const attendanceDateFilter = startDate && endDate ? ` AND sa.attendance_date BETWEEN ? AND ?` : '';
    const attendanceParams = startDate && endDate ? [startDate, endDate] : [];
    
    // Get trip statistics
    const [tripStats] = await pool.query(`
      SELECT 
        COUNT(*) as total_trips,
        SUM(CASE WHEN tm.status = 'Completed' THEN 1 ELSE 0 END) as completed_trips,
        0 as cancelled_trips,
        SUM(CASE WHEN tm.status IN ('In Progress', 'On Time', 'Delayed', 'Overdue') THEN 1 ELSE 0 END) as in_progress_trips
      FROM trip_monitoring tm
      WHERE 1=1 ${tripDateFilter}
    `, tripParams);
    
    // Get attendance statistics
    const [attendanceStats] = await pool.query(`
      SELECT 
        COUNT(*) as total_records,
        SUM(CASE WHEN sa.boarding_status = 'Boarded' THEN 1 ELSE 0 END) as boarded,
        SUM(CASE WHEN sa.dropoff_status = 'Dropped Off' THEN 1 ELSE 0 END) as alighted,
        SUM(CASE WHEN sa.boarding_status <> 'Boarded' THEN 1 ELSE 0 END) as not_boarded
      FROM student_attendance sa
      WHERE 1=1 ${attendanceDateFilter}
    `, attendanceParams);
    
    // Get route performance
    const [routePerformance] = await pool.query(`
      SELECT 
        r.routeName AS route_name,
        COUNT(DISTINCT tm.id) as trip_count,
        AVG(
          CASE
            WHEN tm.status = 'Completed' AND tm.actual_return_time IS NOT NULL THEN
              TIMESTAMPDIFF(MINUTE, tm.departure_time, tm.actual_return_time)
            ELSE NULL
          END
        ) as avg_trip_duration_minutes
      FROM trip_monitoring tm
      JOIN routes r ON tm.route_id = r.id
      WHERE 1=1 ${tripDateFilter}
      GROUP BY r.routeCode, r.routeName
      ORDER BY trip_count DESC
      LIMIT 10
    `, tripParams);
    
    return res.status(200).json({
      success: true,
      message: "Operational reports retrieved successfully.",
      data: {
        tripStats: tripStats[0],
        attendanceStats: attendanceStats[0],
        routePerformance,
      },
    });
  } catch (error) {
    console.error("Get operational reports error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch operational reports.",
    });
  }
};

const getFinancialReports = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const dateFilter = startDate && endDate ? ` AND fmr.createdAt BETWEEN ? AND ?` : '';
    const params = startDate && endDate ? [startDate, `${endDate} 23:59:59`] : [];
    
    // Get fuel costs
    const [fuelCosts] = await pool.query(`
      SELECT 
        SUM(amount) as total_fuel_cost,
        AVG(amount) as avg_fuel_cost,
        COUNT(*) as total_requests
      FROM fuel_maintenance_requests fmr
      WHERE fmr.requestType = 'Fuel' AND fmr.status = 'Approved' ${dateFilter}
    `, params);
    
    // Get maintenance costs
    const [maintenanceCosts] = await pool.query(`
      SELECT 
        SUM(amount) as total_maintenance_cost,
        AVG(amount) as avg_maintenance_cost,
        COUNT(*) as total_requests
      FROM fuel_maintenance_requests fmr
      WHERE fmr.requestType IN ('Service', 'Repair and Maintenance') AND fmr.status = 'Approved' ${dateFilter}
    `, params);
    
    // Get costs by vehicle
    const [costsByVehicle] = await pool.query(`
      SELECT 
        vp.plate_number,
        SUM(CASE WHEN fmr.requestType = 'Fuel' AND fmr.status = 'Approved' THEN fmr.amount ELSE 0 END) as fuel_cost,
        SUM(CASE WHEN fmr.requestType IN ('Service', 'Repair and Maintenance') AND fmr.status = 'Approved' THEN fmr.amount ELSE 0 END) as maintenance_cost,
        SUM(CASE WHEN fmr.status = 'Approved' THEN fmr.amount ELSE 0 END) as total_cost
      FROM fuel_maintenance_requests fmr
      JOIN number_plates vp ON fmr.numberPlate = vp.plate_number
      WHERE fmr.status = 'Approved' ${dateFilter}
      GROUP BY vp.plate_number
      ORDER BY total_cost DESC
      LIMIT 10
    `, params);
    
    return res.status(200).json({
      success: true,
      message: "Financial reports retrieved successfully.",
      data: {
        fuelCosts: fuelCosts[0],
        maintenanceCosts: maintenanceCosts[0],
        costsByVehicle,
      },
    });
  } catch (error) {
    console.error("Get financial reports error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch financial reports.",
    });
  }
};

const getComplianceReports = async (req, res) => {
  try {
    // Get document status
    const [documentStatus] = await pool.query(`
      SELECT 
        documentType AS document_type,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'valid' THEN 1 ELSE 0 END) as valid,
        SUM(CASE WHEN status = 'expiring_soon' THEN 1 ELSE 0 END) as expiring,
        SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) as expired
      FROM compliance_documents
      WHERE isLatestVersion = TRUE
      GROUP BY documentType
    `);
    
    // Get documents expiring soon (within 30 days)
    const [expiringSoon] = await pool.query(`
      SELECT 
        cd.id,
        cd.documentType AS document_type,
        cd.entityIdentifier AS number_plate,
        cd.validToDate AS expiry_date,
        cd.uploadedBy AS firstName,
        '' AS lastName
      FROM compliance_documents cd
      WHERE cd.isLatestVersion = TRUE
        AND cd.validToDate BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)
      ORDER BY cd.validToDate ASC
    `);
    
    // Get audit logs for compliance-relevant actions
    const [complianceAudits] = await pool.query(`
      SELECT 
        al.domain,
        al.entityType,
        al.action,
        COUNT(*) as count,
        MAX(al.createdAt) as last_occurrence
      FROM audit_logs al
      WHERE al.complianceRelevant = 1
      GROUP BY al.domain, al.entityType, al.action
      ORDER BY count DESC
      LIMIT 20
    `);
    
    return res.status(200).json({
      success: true,
      message: "Compliance reports retrieved successfully.",
      data: {
        documentStatus,
        expiringSoon,
        complianceAudits,
      },
    });
  } catch (error) {
    console.error("Get compliance reports error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch compliance reports.",
    });
  }
};

const getStaffReports = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const attendanceDateFilter = startDate && endDate ? ` AND sa.attendance_date BETWEEN ? AND ?` : '';
    const incidentDateFilter = startDate && endDate ? ` AND ir.incidentDate BETWEEN ? AND ?` : '';
    const dateParams = startDate && endDate ? [startDate, endDate] : [];
    
    // Get staff statistics
    const [staffStats] = await pool.query(`
      SELECT 
        role,
        COUNT(*) as total_staff,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_staff,
        SUM(CASE WHEN status IN ('inactive', 'suspended') THEN 1 ELSE 0 END) as inactive_staff
      FROM users
      WHERE role IN ('Driver', 'Bus Assistant')
      GROUP BY role
    `);
    
    // Get staff attendance
    const [staffAttendance] = await pool.query(`
      SELECT 
        u.firstName,
        u.lastName,
        u.role,
        COUNT(sa.id) as total_days,
        SUM(CASE WHEN sa.present = 1 THEN 1 ELSE 0 END) as days_present,
        ROUND((SUM(CASE WHEN sa.present = 1 THEN 1 ELSE 0 END) / COUNT(sa.id)) * 100, 2) as attendance_rate
      FROM staff_attendance sa
      JOIN users u ON sa.user_id = u.id
      WHERE 1=1 ${attendanceDateFilter}
      GROUP BY u.id, u.firstName, u.lastName, u.role
      ORDER BY attendance_rate DESC
    `, dateParams);
    
    // Get incident reports by staff
    const [staffIncidents] = await pool.query(`
      SELECT 
        u.firstName,
        u.lastName,
        u.role,
        COUNT(ir.id) as incident_count
      FROM incident_reports ir
      JOIN users u ON ir.createdByUserId = u.id
      WHERE 1=1 ${incidentDateFilter}
      GROUP BY u.id, u.firstName, u.lastName, u.role
      ORDER BY incident_count DESC
    `, dateParams);
    
    return res.status(200).json({
      success: true,
      message: "Staff reports retrieved successfully.",
      data: {
        staffStats,
        staffAttendance,
        staffIncidents,
      },
    });
  } catch (error) {
    console.error("Get staff reports error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch staff reports.",
    });
  }
};

module.exports = {
  getComplianceExpiryAlerts,
  getOperationalReports,
  getFinancialReports,
  getComplianceReports,
  getStaffReports,
};
