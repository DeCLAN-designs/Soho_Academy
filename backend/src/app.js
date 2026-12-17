require("dotenv").config();
process.env.TZ = process.env.APP_TIMEZONE || "Africa/Nairobi";
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const morgan = require("morgan");
const {
  requestErrorLogStream,
  requestLogStream,
} = require("./utils/logger.js");
const authRoutes = require("./routes/auth.routes.js");
const messagesRoutes = require("./routes/messages.routes.js");
const announcementsRoutes = require("./routes/announcements.routes.js");
const complianceDocumentRoutes = require("./routes/complianceDocument.routes.js");
const complaintRoutes = require("./routes/complaint.routes.js");
const fleetRoutes = require("./routes/fleet.routes.js");
const fuelMaintenanceRoutes = require("./routes/fuelMaintenance.routes.js");
const fuelRequestsRoutes = require("./routes/fuelRequests.routes.js");
const incidentRoutes = require("./routes/incident.routes.js");
const parentRoutes = require("./routes/parent.routes.js");
const parentTransportRoutes = require("./routes/parentTransport.routes.js");
const staffAttendanceRoutes = require("./routes/staffAttendance.routes.js");
const routeRoutes = require("./routes/routes.routes.js");
const stopRoutes = require("./routes/stops.routes.js");
const studentAssignmentsRoutes = require("./routes/studentAssignments.routes.js");
const studentAttendanceRoutes = require("./routes/studentAttendance.routes.js");
const studentRoutes = require("./routes/student.routes.js");
const tripsRoutes = require("./routes/trips.routes.js");
const usersRoutes = require("./routes/users.routes.js");
const tmRouteRoutes = require("./routes/route.routes.js");
const tmFleetRoutes = require("./routes/fleet.routes.js");
const tmStaffRoutes = require("./routes/staff.routes.js");
const tmTripRoutes = require("./routes/trip.routes.js");
const studentTransportRoutes = require("./routes/studentTransport.routes.js");
const vehicleRouteAssignmentRoutes = require("./routes/vehicleRouteAssignment.routes.js");
const transportCalendarRoutes = require("./routes/transportCalendar.routes.js");
const academicCalendarRoutes = require('./routes/academicCalendar.routes.js');
const realtimeRoutes = require('./routes/realtime.routes.js');
const schedulerRoutes = require('./routes/scheduler.routes.js');
const auditRoutes = require('./routes/audit.routes.js');
const settingsRoutes = require('./routes/settings.routes.js');
const reportsRoutes = require('./routes/reports.routes.js');
const safetyAuditsRoutes = require('./routes/safetyAudits.routes.js');
const violationsRoutes = require('./routes/violations.routes.js');
const emergencyManagementRoutes = require('./routes/emergencyManagement.routes.js');
const tripGenerationRoutes = require('./routes/tripGeneration.routes.js');
const { auditLogMiddleware } = require("./middlewares/auditLog.middleware.js");

const app = express();
// API endpoints should not rely on ETag-based caching. Disabling ETag avoids
// 304 responses with empty bodies which can confuse fetch clients.
app.set("etag", false);
app.use(auditLogMiddleware);

const allowedOrigins = [
  process.env.FRONTEND_ORIGIN,
  process.env.FRONTEND_URL,
  process.env.PROD_FRONTEND_ORIGIN,
  process.env.PROD_FRONTEND_URL,
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
  "https://soho-academy-frontend.onrender.com",
].filter(Boolean);

// Security middleware
app.use(helmet());

// CORS — allow the configured frontend origins and local development hosts.
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Cookie"],
  })
);

// Logging
const requestLogFormat =
  ":method :url :status :response-time ms - :res[content-length]";

app.use(
  morgan(requestLogFormat, {
    stream: requestLogStream,
  })
);
app.use(
  morgan(requestLogFormat, {
    skip: (_req, res) => res.statusCode < 400,
    stream: requestErrorLogStream,
  })
);

// Body parsing
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

// Prevent caching of API responses (sensitive data / avoids conditional GET noise).
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

const communicationDisabledResponse = (_req, res) =>
  res.status(503).json({
    success: false,
    message: "Notifications are temporarily disabled.",
  });

// Routes
app.use("/api/auth", authRoutes);
app.use('/api/notifications', communicationDisabledResponse);
app.use("/api/messages", messagesRoutes);
app.use("/api/announcements", announcementsRoutes);
app.use("/api/transport-manager/announcements", announcementsRoutes);
app.use("/api/users", usersRoutes);
app.use("/api", fleetRoutes);
app.use("/api/compliance-documents", complianceDocumentRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/fuel-maintenance", fuelMaintenanceRoutes);
app.use("/api/fuel-requests", fuelRequestsRoutes);
app.use("/api/incidents", incidentRoutes);
app.use("/api/parent", parentRoutes);
app.use("/api/staff", staffAttendanceRoutes);
app.use("/api", routeRoutes);
app.use("/api", stopRoutes);
app.use("/api", studentAssignmentsRoutes);
app.use("/api", studentAttendanceRoutes);
app.use("/api", tripsRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/transport-manager", tmRouteRoutes);
app.use("/api/transport-manager", tmFleetRoutes);
app.use("/api/transport-manager", tmStaffRoutes);
app.use("/api/transport-manager", tmTripRoutes);
app.use("/api/transport-manager", studentTransportRoutes);
app.use("/api/transport-manager", parentTransportRoutes);
app.use("/api/transport-manager/vehicle-assignments", vehicleRouteAssignmentRoutes);
app.use("/api/transport-manager", transportCalendarRoutes);
app.use('/api/transport-manager', academicCalendarRoutes);
app.use('/api/transport-manager', auditRoutes);
app.use('/api/transport-manager', settingsRoutes);
app.use('/api/transport-manager/reports', reportsRoutes);
app.use('/api/transport-manager/safety-audits', safetyAuditsRoutes);
app.use('/api/transport-manager/violations', violationsRoutes);
app.use('/api/transport-manager/emergency-management', emergencyManagementRoutes);

app.use('/api/realtime', realtimeRoutes);
app.use('/api/scheduler', schedulerRoutes);
app.use('/api/trip-generation', tripGenerationRoutes);

// Health check
app.get("/health", (_, res) => {
  res.status(200).json({ status: "OK" });
});

// Metrics endpoint for Prometheus
try {
  const { registry } = require('./utils/metrics');
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', registry.contentType);
    res.end(await registry.metrics());
  });
} catch (e) {
  console.warn('Prometheus metrics not available', e && e.message);
}

module.exports = app;
