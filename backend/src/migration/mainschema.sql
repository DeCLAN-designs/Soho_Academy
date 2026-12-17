-- =============================================================================
--                    SCHOOL TRANSPORT MANAGEMENT SYSTEM
--                 Complete Fresh-Install Database Schema (64 Tables)
-- =============================================================================
-- MySQL 8.0+ / TiDB compatible. This is the authoritative baseline for a new
-- database and incorporates both normalized and legacy application schemas.
SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

-- =============================================================================
-- 1.  CORE IDENTITY & ACCESS MANAGEMENT
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. users
-- System actors (parents, drivers, staff, admins) with roles and security tracking.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY COMMENT 'Unique user ID',
    firstName VARCHAR(255) NOT NULL COMMENT 'Given name',
    lastName VARCHAR(255) NOT NULL COMMENT 'Family name',
    email VARCHAR(255) NOT NULL UNIQUE COMMENT 'Login email (unique)',
    phoneNumber VARCHAR(20) NOT NULL UNIQUE COMMENT 'Primary contact number',
    parentIdType VARCHAR(10) NULL COMMENT 'National ID type (e.g., ID, Passport)',
    parentIdNumber VARCHAR(50) NULL COMMENT 'Parent identifier for linking to students',
    numberPlate VARCHAR(20) NULL COMMENT 'Vehicle plate if user is a driver',
    profilePhotoUrl VARCHAR(500) NULL COMMENT 'S3/Cloudinary URL of profile picture',
    profilePhotoKey VARCHAR(255) NULL COMMENT 'Storage key for the photo',
    password VARCHAR(255) NOT NULL COMMENT 'Bcrypt-hashed password',
    role ENUM('Parent', 'Driver', 'Bus Assistant', 'Transport Manager', 'Fuel Manager', 'School Admin') NOT NULL COMMENT 'User role',
    status ENUM('active', 'suspended', 'inactive') NOT NULL DEFAULT 'active' COMMENT 'Account status',
    failedLoginAttempts INT NOT NULL DEFAULT 0 COMMENT 'Consecutive failed logins',
    lockedUntil TIMESTAMP NULL COMMENT 'Account locked until this time',
    lastLoginAt TIMESTAMP NULL COMMENT 'Last successful login timestamp',
    passwordChangedAt TIMESTAMP NULL COMMENT 'Last password change',
    mustChangePassword BOOLEAN NOT NULL DEFAULT FALSE COMMENT 'Force password reset on next login',
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_phoneNumber_numeric CHECK (phoneNumber REGEXP '^[0-9]+$'),
    CONSTRAINT uq_parent_identifier UNIQUE (parentIdType, parentIdNumber),
    INDEX idx_users_role (role),
    INDEX idx_users_status (status),
    INDEX idx_users_email (email)
) COMMENT='System users with roles and security tracking';

-- -----------------------------------------------------------------------------
-- 2. students
-- Core learner records and parent linkage.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admissionNumber VARCHAR(50) NOT NULL UNIQUE,
    firstName VARCHAR(255) NOT NULL,
    lastName VARCHAR(255) NOT NULL,
    grade VARCHAR(100) NOT NULL,
    stream VARCHAR(50) NOT NULL,
    parentContact VARCHAR(20) NOT NULL,
    parentIdType VARCHAR(10) NULL,
    parentIdNumber VARCHAR(50) NULL,
    admissionDate DATE NOT NULL,
    status ENUM('active', 'withdrawn') NOT NULL DEFAULT 'active',
    withdrawalDate DATE NULL,
    withdrawalReason VARCHAR(255) NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_students_parent_identifier (parentIdType, parentIdNumber),
    INDEX idx_students_status (status)
) COMMENT='Student master records';

-- -----------------------------------------------------------------------------
-- 3. student_parent_contact_changes
-- Audit trail for student parent contact changes.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS student_parent_contact_changes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    studentId INT NOT NULL,
    previousContact VARCHAR(20) NOT NULL,
    newContact VARCHAR(20) NOT NULL,
    changedByUserId INT NOT NULL,
    changedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_student_contact_student FOREIGN KEY (studentId)
        REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_student_contact_user FOREIGN KEY (changedByUserId)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    INDEX idx_student_contact_student (studentId),
    INDEX idx_student_contact_changed_at (changedAt)
) COMMENT='Audit trail for student parent contact changes';

-- -----------------------------------------------------------------------------
-- 4. staff_profiles
-- Extended profile for employees (drivers, assistants, managers).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NOT NULL UNIQUE COMMENT 'FK to users.id',
    employeeId VARCHAR(50) NOT NULL UNIQUE COMMENT 'Staff ID',
    dateOfBirth DATE NULL,
    hireDate DATE NOT NULL,
    terminationDate DATE NULL,
    emergencyContactName VARCHAR(255) NULL,
    emergencyContactPhone VARCHAR(20) NULL,
    address TEXT NULL,
    department VARCHAR(100) NULL,
    performanceRating DECIMAL(3,2) NULL CHECK (performanceRating BETWEEN 0 AND 5),
    totalComplaints INT NOT NULL DEFAULT 0,
    totalIncidents INT NOT NULL DEFAULT 0,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_staff_profile_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_staff_employee_id (employeeId)
) COMMENT='Extended profile for employees (drivers, assistants, managers)';

-- -----------------------------------------------------------------------------
-- 5. driver_licenses
-- Driver license and PSV badge details.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS driver_licenses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NOT NULL COMMENT 'FK to users.id',
    licenseNumber VARCHAR(100) NOT NULL COMMENT 'License number',
    licenseType ENUM('A', 'B', 'C', 'D', 'E', 'F') NOT NULL COMMENT 'License class',
    issuingAuthority VARCHAR(255) NOT NULL,
    issueDate DATE NOT NULL,
    expiryDate DATE NOT NULL,
    psvBadgeNumber VARCHAR(50) NULL COMMENT 'PSV badge if applicable',
    psvBadgeExpiry DATE NULL,
    status ENUM('valid', 'expired', 'suspended', 'revoked') NOT NULL DEFAULT 'valid',
    isPrimary BOOLEAN NOT NULL DEFAULT TRUE COMMENT 'Primary license for the driver',
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_driver_license_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT uq_driver_license_number UNIQUE (licenseNumber),
    INDEX idx_driver_license_expiry (expiryDate),
    INDEX idx_driver_license_user (userId, status)
) COMMENT='Driver license and PSV badge details';

-- =============================================================================
-- 2.  FLEET MANAGEMENT (Vehicles, Fuel, Maintenance)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 6. vehicles
-- Fleet vehicles with compliance tracking. (isCompliant generated column removed
-- for TiDB compatibility; compute in queries instead.)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL UNIQUE COMMENT 'Vehicle registration number',
    status ENUM('active', 'in_route', 'maintenance', 'breakdown', 'retired', 'inactive') NOT NULL DEFAULT 'active',
    capacity INT NOT NULL DEFAULT 0 COMMENT 'Seating capacity',
    vehicleType ENUM('Bus', 'Mini Bus', 'Van', 'SUV', 'Sedan') NOT NULL DEFAULT 'Bus',
    make VARCHAR(100) NULL,
    model VARCHAR(100) NULL,
    year INT NULL,
    vin VARCHAR(50) NULL COMMENT 'Chassis/VIN',
    engineNumber VARCHAR(50) NULL,
    chassisNumber VARCHAR(50) NULL,
    fuelType ENUM('diesel', 'petrol', 'electric', 'hybrid') NOT NULL DEFAULT 'diesel',
    insuranceProvider VARCHAR(255) NULL,
    insurancePolicyNumber VARCHAR(100) NULL,
    insuranceExpiryDate DATE NULL,
    inspectionExpiryDate DATE NULL,
    lastServiceDate DATE NULL,
    nextServiceDate DATE NULL,
    nextServiceMileage INT NULL,
    currentMileage INT NOT NULL DEFAULT 0 COMMENT 'Odometer reading',
    fuelCapacity DECIMAL(8,2) NULL COMMENT 'Tank capacity in liters',
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_vehicle_status (status),
    INDEX idx_vehicle_insurance_expiry (insuranceExpiryDate),
    INDEX idx_vehicle_inspection_expiry (inspectionExpiryDate)
) COMMENT='Fleet vehicles with compliance tracking';

-- -----------------------------------------------------------------------------
-- 7. number_plates
-- Legacy vehicle registry.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS number_plates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL UNIQUE,
    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    capacity INT NOT NULL DEFAULT 0,
    insuranceExpiryDate DATE NULL,
    inspectionExpiryDate DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_number_plates_status (status)
) COMMENT='Legacy vehicle registry';

-- -----------------------------------------------------------------------------
-- 8. vehicle_details
-- Legacy detailed vehicle metadata.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicle_details (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL UNIQUE,
    model VARCHAR(255) NULL,
    type ENUM('School Bus', 'Mini Van', 'Coaster') NULL,
    year INT NULL,
    capacity INT NULL,
    color VARCHAR(100) NULL,
    fuelType ENUM('Diesel', 'Petrol', 'Electric') NULL,
    status ENUM('Active', 'Maintenance', 'Inactive') NULL,
    assignedDriver VARCHAR(255) NULL,
    assignedAssistant VARCHAR(255) NULL,
    assignedRoute VARCHAR(255) NULL,
    lastService VARCHAR(50) NULL,
    mileage INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_vehicle_details_plate FOREIGN KEY (plate_number)
        REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE CASCADE
) COMMENT='Legacy detailed vehicle metadata';

-- -----------------------------------------------------------------------------
-- 9. vehicle_assignments
-- Historical vehicle-to-driver assignments.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicle_assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL,
    driverUserId INT NOT NULL,
    startDate DATE NOT NULL,
    endDate DATE NULL,
    reason VARCHAR(255) NULL,
    createdByUserId INT NOT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_vehicle_assign_plate FOREIGN KEY (plate_number)
        REFERENCES vehicles(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_vehicle_assign_driver FOREIGN KEY (driverUserId)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_vehicle_assign_created_by FOREIGN KEY (createdByUserId)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    INDEX idx_vehicle_assign_dates (startDate, endDate)
) COMMENT='Historical vehicle-to-driver assignments';

-- -----------------------------------------------------------------------------
-- 10. fuel_logs
-- Fuel purchase logs for each vehicle.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fuel_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL COMMENT 'FK to vehicles.plate_number',
    driverUserId INT NOT NULL COMMENT 'Driver who refueled',
    fuelDate DATE NOT NULL,
    fuelTime TIME NOT NULL,
    mileage INT NOT NULL COMMENT 'Odometer at refuel',
    fuelType ENUM('diesel', 'petrol', 'electric', 'hybrid') NOT NULL,
    litersFilled DECIMAL(8,2) NOT NULL,
    costPerLiter DECIMAL(8,2) NOT NULL,
    totalCost DECIMAL(12,2) NOT NULL,
    stationName VARCHAR(255) NULL,
    stationLocation VARCHAR(255) NULL,
    receiptNumber VARCHAR(100) NULL,
    isVerified BOOLEAN NOT NULL DEFAULT FALSE,
    verifiedByUserId INT NULL COMMENT 'Manager who verified',
    verifiedAt TIMESTAMP NULL,
    notes TEXT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_fuel_log_plate FOREIGN KEY (plate_number) REFERENCES vehicles(plate_number) ON DELETE RESTRICT,
    CONSTRAINT fk_fuel_log_driver FOREIGN KEY (driverUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_fuel_log_verified_by FOREIGN KEY (verifiedByUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_fuel_log_plate_date (plate_number, fuelDate),
    INDEX idx_fuel_log_driver (driverUserId),
    INDEX idx_fuel_log_date (fuelDate)
) COMMENT='Fuel purchase logs for each vehicle';

-- -----------------------------------------------------------------------------
-- 11. maintenance_records
-- Vehicle maintenance and repair jobs.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS maintenance_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL COMMENT 'FK to vehicles.plate_number',
    maintenanceType ENUM('scheduled', 'preventive', 'corrective', 'emergency', 'inspection') NOT NULL,
    category ENUM(
        'Engine', 'Transmission', 'Brakes', 'Suspension', 'Electrical',
        'Body Work', 'Tires', 'Oil Change', 'General Service', 'Insurance Claim', 'Other'
    ) NOT NULL,
    serviceDate DATE NOT NULL,
    completionDate DATE NULL,
    mileage INT NOT NULL COMMENT 'Odometer at service start',
    description TEXT NOT NULL,
    workPerformed TEXT NULL,
    partsUsed TEXT NULL,
    laborCost DECIMAL(12,2) NULL,
    partsCost DECIMAL(12,2) NULL,
    totalCost DECIMAL(12,2) NULL,
    serviceProvider VARCHAR(255) NULL,
    technicianName VARCHAR(255) NULL,
    nextServiceMileage INT NULL,
    nextServiceDate DATE NULL,
    status ENUM('pending', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
    createdByUserId INT NOT NULL,
    completedByUserId INT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_maintenance_plate FOREIGN KEY (plate_number) REFERENCES vehicles(plate_number) ON DELETE RESTRICT,
    CONSTRAINT fk_maintenance_created_by FOREIGN KEY (createdByUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_maintenance_completed_by FOREIGN KEY (completedByUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_maintenance_plate (plate_number),
    INDEX idx_maintenance_status (status),
    INDEX idx_maintenance_date (serviceDate)
) COMMENT='Vehicle maintenance and repair jobs';

-- =============================================================================
-- 3.  ROUTE MANAGEMENT
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 12. routes
-- Route templates (recurring, without specific dates). (isFull generated column
-- removed for TiDB compatibility; compute in queries instead.)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS routes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    routeCode VARCHAR(50) NULL UNIQUE COMMENT 'Normalized route identifier',
    routeName VARCHAR(255) NULL COMMENT 'Normalized route name',
    route_id VARCHAR(50) NULL UNIQUE COMMENT 'Legacy route identifier',
    route_name VARCHAR(200) NULL COMMENT 'Legacy route name',
    description TEXT NULL,
    routeType ENUM('pickup', 'dropoff', 'combined') NULL DEFAULT 'combined',
    routeDate DATE NULL,
    startTime TIME NULL,
    endTime TIME NULL,
    estimatedDurationMinutes INT NULL,
    totalDistanceKm DECIMAL(8,2) NULL,
    status ENUM('active', 'inactive', 'completed', 'cancelled', 'Active', 'Inactive', 'Draft') NOT NULL DEFAULT 'active',
    maxCapacity INT NOT NULL DEFAULT 0 COMMENT 'Maximum students on this route',
    currentStudentCount INT NOT NULL DEFAULT 0 COMMENT 'Currently assigned students',
    total_stops INT NOT NULL DEFAULT 0,
    vehicle_plate VARCHAR(20) NULL,
    vehicle_model VARCHAR(100) NULL,
    assigned_driver VARCHAR(100) NULL,
    assigned_assistant VARCHAR(100) NULL,
    driver_id INT NULL,
    assistant_id INT NULL,
    createdByUserId INT NULL COMMENT 'Who created the normalized route',
    created_by_user_id INT NULL COMMENT 'Who created the legacy route',
    deleted_at TIMESTAMP NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_routes_created_by FOREIGN KEY (createdByUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_routes_created_by_legacy FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_routes_vehicle_plate FOREIGN KEY (vehicle_plate) REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_routes_driver FOREIGN KEY (driver_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_routes_assistant FOREIGN KEY (assistant_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_route_status (status),
    INDEX idx_routes_route_id (route_id),
    INDEX idx_routes_vehicle_plate (vehicle_plate),
    INDEX idx_routes_deleted (deleted_at)
) COMMENT='Route templates (recurring, without specific dates)';

-- -----------------------------------------------------------------------------
-- 13. stops
-- Route stops with GPS and timing data.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stops (
    id INT AUTO_INCREMENT PRIMARY KEY,
    stop_id VARCHAR(20) NULL UNIQUE COMMENT 'Legacy stop identifier',
    routeId INT NULL COMMENT 'FK to routes.id for normalized routes',
    route_id INT NULL COMMENT 'FK to routes.id for legacy routes',
    stopOrder INT NULL COMMENT 'Sequence along the normalized route',
    sequence_order INT NULL COMMENT 'Sequence along the legacy route',
    stopType ENUM('pickup', 'dropoff', 'both', 'Pickup', 'Dropoff', 'Both') NULL,
    stop_type ENUM('pickup', 'dropoff', 'both', 'Pickup', 'Dropoff', 'Both') NULL,
    locationName VARCHAR(255) NULL,
    stop_name VARCHAR(200) NULL,
    address TEXT NULL,
    landmark VARCHAR(200) NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    geofenceRadiusMeters INT NULL DEFAULT 100 COMMENT 'GPS geofence radius',
    scheduledTime TIME NULL COMMENT 'Target arrival time',
    timeWindowMinutes INT NULL DEFAULT 5 COMMENT 'Allowed lateness (minutes)',
    timeAllocation TIME NULL,
    estimatedArrival TIME NULL,
    isMandatory BOOLEAN NOT NULL DEFAULT TRUE COMMENT 'Must stop even if no students?',
    students_assigned INT NOT NULL DEFAULT 0,
    status ENUM('active', 'inactive', 'Active', 'Inactive') NOT NULL DEFAULT 'active',
    created_by_user_id INT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    CONSTRAINT uq_route_stop_order UNIQUE (routeId, stopOrder),
    CONSTRAINT uk_stops_route_sequence UNIQUE (route_id, sequence_order),
    CONSTRAINT fk_stops_route FOREIGN KEY (routeId) REFERENCES routes(id) ON DELETE CASCADE,
    CONSTRAINT fk_stops_route_legacy FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE,
    CONSTRAINT fk_stops_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_stops_route (routeId),
    INDEX idx_stops_route_legacy (route_id),
    INDEX idx_stops_location (latitude, longitude),
    INDEX idx_stops_status (status),
    INDEX idx_stops_deleted (deleted_at)
) COMMENT='Route stops with GPS and timing data';

-- -----------------------------------------------------------------------------
-- 14. route_stops
-- Legacy route stop records.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_stops (
    id INT AUTO_INCREMENT PRIMARY KEY,
    routeId INT NOT NULL,
    stopType ENUM('pickup', 'dropoff') NOT NULL,
    stopOrder INT NOT NULL,
    locationName VARCHAR(255) NOT NULL,
    address TEXT NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    geofenceRadiusMeters INT NULL DEFAULT 100,
    scheduledTime TIME NULL,
    timeWindowMinutes INT NULL DEFAULT 5,
    estimatedArrival TIME NULL,
    isMandatory BOOLEAN NOT NULL DEFAULT TRUE,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_route_stop_order_legacy UNIQUE (routeId, stopOrder),
    CONSTRAINT fk_route_stops_route FOREIGN KEY (routeId)
        REFERENCES routes(id) ON UPDATE CASCADE ON DELETE CASCADE,
    INDEX idx_route_stop_route (routeId),
    INDEX idx_route_stop_location (latitude, longitude)
) COMMENT='Legacy route stop records';

-- -----------------------------------------------------------------------------
-- 15. route_assignments
-- Assignment of vehicles/staff to routes (historical and current).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    routeId INT NOT NULL COMMENT 'FK to routes.id',
    route_id INT NULL COMMENT 'Legacy FK alias',
    plate_number VARCHAR(20) NULL COMMENT 'FK to vehicles.plate_number',
    numberPlate VARCHAR(20) NULL COMMENT 'Legacy plate alias',
    vehicle_plate VARCHAR(20) NULL COMMENT 'Legacy plate alias',
    driverUserId INT NOT NULL COMMENT 'FK to users.id (role Driver)',
    driver_user_id INT NULL COMMENT 'Legacy driver alias',
    assistantUserId INT NULL COMMENT 'FK to users.id (role Bus Assistant)',
    assistant_user_id INT NULL COMMENT 'Legacy assistant alias',
    status ENUM('active', 'inactive', 'completed', 'cancelled', 'Active', 'Inactive') NOT NULL DEFAULT 'active',
    assignedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completedAt TIMESTAMP NULL,
    assignmentNotes TEXT NULL,
    createdByUserId INT NULL,
    created_by_user_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_route_assignment_active UNIQUE (routeId, status, assignedAt),
    CONSTRAINT fk_route_assign_route FOREIGN KEY (routeId) REFERENCES routes(id) ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_route_legacy FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_plate FOREIGN KEY (plate_number) REFERENCES vehicles(plate_number) ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_number_plate FOREIGN KEY (numberPlate) REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_vehicle_plate FOREIGN KEY (vehicle_plate) REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_driver FOREIGN KEY (driverUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_driver_legacy FOREIGN KEY (driver_user_id) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_assistant FOREIGN KEY (assistantUserId) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_route_assign_assistant_legacy FOREIGN KEY (assistant_user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_route_assign_created_by FOREIGN KEY (createdByUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_route_assign_created_by_legacy FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_route_assign_route (routeId, status),
    INDEX idx_route_assign_driver (driverUserId, status),
    INDEX idx_route_assign_plate (plate_number, status)
) COMMENT='Assignment of vehicles/staff to routes (historical and current)';

-- -----------------------------------------------------------------------------
-- 16. route_student_assignments
-- Which students are assigned to which route and their boarding/alighting stops.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_student_assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    routeId INT NOT NULL COMMENT 'FK to routes.id',
    studentId INT NOT NULL COMMENT 'FK to students.id',
    pickupStopId INT NULL COMMENT 'FK to stops.id (where student boards)',
    dropoffStopId INT NULL COMMENT 'FK to stops.id (where student alights)',
    assignedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    assignedByUserId INT NOT NULL,
    status ENUM('active', 'inactive', 'removed') NOT NULL DEFAULT 'active',
    removalReason VARCHAR(255) NULL,
    removedAt TIMESTAMP NULL,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_route_student_active UNIQUE (routeId, studentId, status),
    CONSTRAINT fk_route_student_route FOREIGN KEY (routeId) REFERENCES routes(id) ON DELETE RESTRICT,
    CONSTRAINT fk_route_student_student FOREIGN KEY (studentId) REFERENCES students(id) ON DELETE RESTRICT,
    CONSTRAINT fk_route_student_pickup_stop FOREIGN KEY (pickupStopId) REFERENCES stops(id) ON DELETE SET NULL,
    CONSTRAINT fk_route_student_dropoff_stop FOREIGN KEY (dropoffStopId) REFERENCES stops(id) ON DELETE SET NULL,
    CONSTRAINT fk_route_student_assigned_by FOREIGN KEY (assignedByUserId) REFERENCES users(id) ON DELETE RESTRICT,
    INDEX idx_route_student_route (routeId, status),
    INDEX idx_route_student_student (studentId, status)
) COMMENT='Which students are assigned to which route and their boarding/alighting stops';

-- =============================================================================
-- 4.  TRIP & ATTENDANCE DOMAIN (Daily execution)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 17. trips
-- Daily trips (instances of routes) with status and student counts.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trips (
    id INT AUTO_INCREMENT PRIMARY KEY,
    routeId INT NOT NULL COMMENT 'FK to routes.id',
    routeAssignmentId INT NOT NULL COMMENT 'FK to route_assignments.id',
    plate_number VARCHAR(20) NOT NULL COMMENT 'FK to vehicles.plate_number',
    driverUserId INT NOT NULL,
    assistantUserId INT NULL,
    tripDate DATE NOT NULL,
    scheduledStartTime TIME NOT NULL,
    trip_type ENUM('Morning', 'Evening') NOT NULL DEFAULT 'Morning',
    actualStartTime TIME NULL,
    estimatedEndTime TIME NULL,
    actualEndTime TIME NULL,
    status ENUM('scheduled', 'started', 'in_progress', 'completed', 'cancelled', 'aborted') NOT NULL DEFAULT 'scheduled',
    startedAt TIMESTAMP NULL,
    inProgressAt TIMESTAMP NULL,
    completedAt TIMESTAMP NULL,
    cancelledAt TIMESTAMP NULL,
    cancellationReason VARCHAR(255) NULL,
    totalStudents INT NOT NULL DEFAULT 0 COMMENT 'Number of students expected',
    boardedCount INT NOT NULL DEFAULT 0,
    droppedOffCount INT NOT NULL DEFAULT 0,
    noShowCount INT NOT NULL DEFAULT 0,
    createdByUserId INT NOT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_trips_route FOREIGN KEY (routeId) REFERENCES routes(id) ON DELETE RESTRICT,
    CONSTRAINT fk_trips_route_assignment FOREIGN KEY (routeAssignmentId) REFERENCES route_assignments(id) ON DELETE RESTRICT,
    CONSTRAINT fk_trips_plate FOREIGN KEY (plate_number) REFERENCES vehicles(plate_number) ON DELETE RESTRICT,
    CONSTRAINT fk_trips_driver FOREIGN KEY (driverUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_trips_assistant FOREIGN KEY (assistantUserId) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_trips_created_by FOREIGN KEY (createdByUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT uq_trip_date_type_assignment UNIQUE (tripDate, trip_type, routeAssignmentId),
    INDEX idx_trip_route (routeId),
    INDEX idx_trip_date (tripDate),
    INDEX idx_trip_status (status),
    INDEX idx_trip_assignment (routeAssignmentId),
    INDEX idx_trip_type (trip_type)
) COMMENT='Daily trips (instances of routes) with status and student counts';

-- -----------------------------------------------------------------------------
-- 18. trip_locations
-- Real-time GPS breadcrumbs for each trip.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trip_locations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tripId INT NOT NULL COMMENT 'FK to trips.id',
    latitude DECIMAL(10,8) NOT NULL,
    longitude DECIMAL(11,8) NOT NULL,
    accuracyMeters DECIMAL(6,2) NULL,
    altitude DECIMAL(8,2) NULL,
    speedKmh DECIMAL(5,2) NULL,
    heading DECIMAL(5,2) NULL,
    recordedAt TIMESTAMP NOT NULL COMMENT 'When the location was captured',
    recordedByUserId INT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_trip_locations_trip FOREIGN KEY (tripId) REFERENCES trips(id) ON DELETE CASCADE,
    CONSTRAINT fk_trip_locations_recorded_by FOREIGN KEY (recordedByUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_trip_locations_trip_time (tripId, recordedAt),
    INDEX idx_trip_locations_coords (latitude, longitude)
) COMMENT='Real-time GPS breadcrumbs for each trip';

-- -----------------------------------------------------------------------------
-- 19. trip_student_attendance
-- Individual student attendance for each trip.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trip_student_attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tripId INT NOT NULL COMMENT 'FK to trips.id',
    studentId INT NOT NULL COMMENT 'FK to students.id',
    routeStopId INT NULL COMMENT 'FK to stops.id (the stop where this event occurred)',
    boardingStatus ENUM('not_boarded', 'boarded', 'dropped_off', 'absent', 'excused') NOT NULL DEFAULT 'not_boarded',
    boardedAt TIMESTAMP NULL,
    droppedOffAt TIMESTAMP NULL,
    boardingLatitude DECIMAL(10,8) NULL,
    boardingLongitude DECIMAL(11,8) NULL,
    dropoffLatitude DECIMAL(10,8) NULL,
    dropoffLongitude DECIMAL(11,8) NULL,
    verifiedByDriverId INT NULL COMMENT 'Driver who marked attendance',
    notes VARCHAR(500) NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_trip_student_attendance UNIQUE (tripId, studentId),
    CONSTRAINT fk_trip_attendance_trip FOREIGN KEY (tripId) REFERENCES trips(id) ON DELETE CASCADE,
    CONSTRAINT fk_trip_attendance_stop FOREIGN KEY (routeStopId) REFERENCES stops(id) ON DELETE SET NULL,
    CONSTRAINT fk_trip_attendance_student FOREIGN KEY (studentId) REFERENCES students(id) ON DELETE RESTRICT,
    CONSTRAINT fk_trip_attendance_driver FOREIGN KEY (verifiedByDriverId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_trip_attendance_trip (tripId),
    INDEX idx_trip_attendance_status (boardingStatus)
) COMMENT='Individual student attendance for each trip';

-- -----------------------------------------------------------------------------
-- 20. trip_events
-- Audit trail of trip events and actions.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trip_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tripId INT NOT NULL COMMENT 'FK to trips.id',
    eventType ENUM(
        'scheduled', 'started', 'in_progress', 'completed', 'cancelled',
        'attendance_updated', 'stop_arrival', 'stop_departure', 'deviation_detected', 'emergency'
    ) NOT NULL,
    description VARCHAR(500) NOT NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    actorUserId INT NULL,
    actorName VARCHAR(255) NULL,
    actorRole VARCHAR(50) NULL,
    metadataJson JSON NULL COMMENT 'Additional structured data',
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_trip_events_trip FOREIGN KEY (tripId) REFERENCES trips(id) ON DELETE CASCADE,
    CONSTRAINT fk_trip_events_actor FOREIGN KEY (actorUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_trip_events_trip (tripId, createdAt),
    INDEX idx_trip_events_type (eventType)
) COMMENT='Audit trail of trip events and actions';

-- -----------------------------------------------------------------------------
-- 21. trip_monitoring
-- Operational daily trip records.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trip_monitoring (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trip_id VARCHAR(30) NOT NULL UNIQUE COMMENT 'Application-generated trip code in TR-YYYYMMDD-<unique suffix> format',
    trip_uuid CHAR(36) NULL UNIQUE,
    route_id INT NOT NULL,
    session ENUM('Morning', 'Evening') NOT NULL DEFAULT 'Morning',
    trip_wave TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Scheduled grade band wave within the session',
    route_snapshot JSON NULL,
    students_snapshot JSON NULL,
    vehicle_snapshot JSON NULL,
    driver_snapshot JSON NULL,
    assistant_snapshot JSON NULL,
    version INT NOT NULL DEFAULT 1,
    created_by_user_id INT NULL,
    generation_source ENUM('cron', 'api', 'cli') NOT NULL DEFAULT 'api',
    vehicle_plate VARCHAR(20) NOT NULL,
    driver_name VARCHAR(100) NOT NULL,
    assistant_name VARCHAR(100) NULL,
    departure_time DATETIME NOT NULL,
    departure_date DATE GENERATED ALWAYS AS (DATE(departure_time)) STORED,
    expected_return_time DATETIME NOT NULL,
    actual_return_time DATETIME NULL,
    status ENUM('In Progress', 'Delayed', 'Completed', 'Not Started', 'Overdue') NOT NULL DEFAULT 'Not Started',
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    stops_completed INT NOT NULL DEFAULT 0,
    total_stops INT NOT NULL,
    delay_reason TEXT NULL,
    delay_minutes INT NULL,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_trip_monitoring_route FOREIGN KEY (route_id)
        REFERENCES routes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_trip_monitoring_vehicle FOREIGN KEY (vehicle_plate)
        REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_trip_monitoring_created_by FOREIGN KEY (created_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT uk_trip_route_date_session_wave UNIQUE (route_id, departure_date, session, trip_wave),
    INDEX idx_trip_monitoring_date (departure_time),
    INDEX idx_trip_monitoring_status (status),
    INDEX idx_trip_monitoring_route (route_id),
    INDEX idx_trip_monitoring_vehicle (vehicle_plate),
    INDEX idx_trip_monitoring_created_by (created_by_user_id),
    INDEX idx_trip_monitoring_session (session)
) COMMENT='Operational daily trip records';

-- -----------------------------------------------------------------------------
-- 22. trip_stops
-- Per-stop progress for operational trips.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trip_stops (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trip_id INT NOT NULL,
    stop_id INT NOT NULL,
    stop_name VARCHAR(200) NOT NULL,
    scheduled_time TIME NOT NULL,
    actual_time DATETIME NULL,
    status ENUM('Pending', 'Completed', 'Missed', 'Skipped') NOT NULL DEFAULT 'Pending',
    sequence_order INT NOT NULL,
    arrival_latitude DECIMAL(10,8) NULL,
    arrival_longitude DECIMAL(11,8) NULL,
    students_picked INT NOT NULL DEFAULT 0,
    students_dropped INT NOT NULL DEFAULT 0,
    completed_at TIMESTAMP NULL,
    CONSTRAINT fk_trip_stops_trip FOREIGN KEY (trip_id)
        REFERENCES trip_monitoring(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_trip_stops_stop FOREIGN KEY (stop_id)
        REFERENCES stops(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    INDEX idx_trip_stops_trip (trip_id),
    INDEX idx_trip_stops_status (status),
    INDEX idx_trip_stops_sequence (trip_id, sequence_order)
) COMMENT='Per-stop progress for operational trips';

-- -----------------------------------------------------------------------------
-- 23. daily_schedule
-- Pre-planned daily trips.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_schedule (
    id INT AUTO_INCREMENT PRIMARY KEY,
    schedule_date DATE NOT NULL,
    route_id INT NOT NULL,
    trip_id VARCHAR(30) NULL UNIQUE,
    departure_time TIME NOT NULL,
    expected_return_time TIME NOT NULL,
    vehicle_plate VARCHAR(20) NOT NULL,
    driver_name VARCHAR(100) NOT NULL,
    assistant_name VARCHAR(100) NULL,
    status ENUM('Scheduled', 'Completed', 'Cancelled', 'Delayed') NOT NULL DEFAULT 'Scheduled',
    actual_trip_id INT NULL,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by_user_id INT NULL,
    CONSTRAINT fk_schedule_route FOREIGN KEY (route_id)
        REFERENCES routes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_schedule_vehicle FOREIGN KEY (vehicle_plate)
        REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_schedule_actual_trip FOREIGN KEY (actual_trip_id)
        REFERENCES trip_monitoring(id) ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_schedule_created_by FOREIGN KEY (created_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT uk_schedule_date_route UNIQUE (schedule_date, route_id),
    INDEX idx_schedule_date (schedule_date),
    INDEX idx_schedule_route (route_id),
    INDEX idx_schedule_status (status)
) COMMENT='Pre-planned daily trips';

-- -----------------------------------------------------------------------------
-- 24. route_assignment_history
-- Legacy route assignment change history.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_assignment_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    route_id INT NOT NULL,
    changed_by_user_id INT NULL,
    change_type ENUM('vehicle_change', 'driver_change', 'assistant_change', 'status_change') NOT NULL,
    old_value VARCHAR(200) NULL,
    new_value VARCHAR(200) NULL,
    change_reason TEXT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_history_route FOREIGN KEY (route_id)
        REFERENCES routes(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_history_changed_by FOREIGN KEY (changed_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    INDEX idx_history_route (route_id),
    INDEX idx_history_date (changed_at),
    INDEX idx_history_type (change_type)
) COMMENT='Legacy route assignment change history';

-- -----------------------------------------------------------------------------
-- 25. student_route_assignment
-- Student assignments to routes and stops.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS student_route_assignment (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    route_id INT NOT NULL,
    stop_id INT NOT NULL,
    trip_type ENUM('Morning', 'Evening', 'Both') NOT NULL DEFAULT 'Both',
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    assigned_by_user_id INT NOT NULL,
    status ENUM('Active', 'Inactive', 'Temporary') NOT NULL DEFAULT 'Active',
    effective_from DATE NOT NULL,
    effective_to DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_student_route_student FOREIGN KEY (student_id)
        REFERENCES students(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_student_route_route FOREIGN KEY (route_id)
        REFERENCES routes(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_student_route_stop FOREIGN KEY (stop_id)
        REFERENCES stops(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_student_route_assigned_by FOREIGN KEY (assigned_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT uk_student_route_type UNIQUE (student_id, route_id, trip_type),
    INDEX idx_student_route_student (student_id),
    INDEX idx_student_route_route (route_id),
    INDEX idx_student_route_stop (stop_id),
    INDEX idx_student_route_status (status)
) COMMENT='Student assignments to routes and stops';

-- -----------------------------------------------------------------------------
-- 26. student_attendance
-- Daily student boarding and drop-off attendance.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS student_attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trip_id INT NOT NULL,
    student_id INT NOT NULL,
    stop_id INT NOT NULL,
    trip_type ENUM('Morning', 'Evening') NOT NULL,
    boarding_status ENUM('Boarded', 'Absent', 'Missed Pickup', 'Parent Pickup') NOT NULL DEFAULT 'Absent',
    dropoff_status ENUM('Dropped Off', 'Not Dropped', 'Parent Pickup', 'Pending') NOT NULL DEFAULT 'Pending',
    boarded_at DATETIME NULL,
    dropped_off_at DATETIME NULL,
    confirmed_by_user_id INT NULL,
    notes TEXT NULL,
    attendance_date DATE NOT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_student_trip_type UNIQUE (student_id, trip_id, trip_type),
    CONSTRAINT fk_attendance_trip FOREIGN KEY (trip_id)
        REFERENCES trip_monitoring(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_student FOREIGN KEY (student_id)
        REFERENCES students(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_stop FOREIGN KEY (stop_id)
        REFERENCES stops(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_attendance_confirmed_by FOREIGN KEY (confirmed_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    INDEX idx_attendance_date (attendance_date),
    INDEX idx_attendance_student (student_id),
    INDEX idx_attendance_trip (trip_id),
    INDEX idx_attendance_stop (stop_id),
    INDEX idx_attendance_boarding_status (boarding_status),
    INDEX idx_attendance_dropoff_status (dropoff_status)
) COMMENT='Daily student boarding and drop-off attendance';

-- -----------------------------------------------------------------------------
-- 27. route_optimization_logs
-- Route optimization results and audit trail.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_optimization_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    route_id INT NOT NULL,
    optimization_date DATE NOT NULL,
    original_distance_km DECIMAL(10,2) NULL,
    optimized_distance_km DECIMAL(10,2) NULL,
    distance_saved_km DECIMAL(10,2) NULL,
    original_fuel_cost DECIMAL(12,2) NULL,
    optimized_fuel_cost DECIMAL(12,2) NULL,
    fuel_savings DECIMAL(12,2) NULL,
    original_duration_min INT NULL,
    optimized_duration_min INT NULL,
    time_saved_min INT NULL,
    peak_hours_avoided BOOLEAN NOT NULL DEFAULT FALSE,
    alternate_routes_suggested TEXT NULL,
    status ENUM('Pending', 'Applied', 'Rejected') NOT NULL DEFAULT 'Pending',
    optimization_data JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by_user_id INT NULL,
    applied_at TIMESTAMP NULL,
    applied_by_user_id INT NULL,
    CONSTRAINT fk_opt_route FOREIGN KEY (route_id)
        REFERENCES routes(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_opt_created_by FOREIGN KEY (created_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_opt_applied_by FOREIGN KEY (applied_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    INDEX idx_opt_route (route_id),
    INDEX idx_opt_date (optimization_date)
) COMMENT='Route optimization results and audit trail';

-- -----------------------------------------------------------------------------
-- 28. scheduler_logs
-- Scheduled job execution and recovery log.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scheduler_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_name VARCHAR(100) NOT NULL,
    run_date DATETIME NOT NULL,
    status ENUM('SUCCESS', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'SUCCESS',
    details JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_scheduler_logs_job_date (job_name, run_date),
    INDEX idx_scheduler_logs_status (status)
) COMMENT='Scheduled job execution and recovery log';

-- -----------------------------------------------------------------------------
-- 29. trip_generation_audit
-- Trip generation execution audit.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trip_generation_audit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    generation_date DATE NOT NULL,
    generation_source ENUM('cron', 'api', 'cli') NOT NULL,
    user_id INT NULL,
    stats JSON NOT NULL,
    success BOOLEAN NOT NULL,
    error_message TEXT NULL,
    execution_time_ms INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_trip_generation_audit_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_generation_date (generation_date),
    INDEX idx_generation_source (generation_source)
) COMMENT='Trip generation execution audit';

-- -----------------------------------------------------------------------------
-- 30. staff_attendance
-- Daily staff attendance.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    present BOOLEAN NOT NULL DEFAULT FALSE,
    check_in_at DATETIME NULL,
    check_out_at DATETIME NULL,
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_staff_attendance_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT uq_staff_attendance_user_date UNIQUE (user_id, attendance_date),
    INDEX idx_staff_attendance_date (attendance_date),
    INDEX idx_staff_attendance_present (present)
) COMMENT='Daily staff attendance';

-- =============================================================================
-- 5.  INCIDENTS, COMPLAINTS, AND COMPLIANCE
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 31. incident_reports
-- Reports of accidents, breakdowns, and other incidents.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS incident_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    incidentNumber VARCHAR(50) NULL UNIQUE COMMENT 'Auto-generated identifier',
    incidentDate DATE NOT NULL,
    incidentTime TIME NOT NULL,
    reportedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    pointOfIncident VARCHAR(255) NOT NULL,
    incidentLatitude DECIMAL(10,8) NULL,
    incidentLongitude DECIMAL(11,8) NULL,
    severityLevel ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium',
    escalationTier ENUM('none', 'supervisor', 'manager', 'executive', 'external') NOT NULL DEFAULT 'none',
    incidentType ENUM(
        'Accident', 'Breakdown', 'Student Injury', 'Medical Emergency',
        'Security Threat', 'Driver Misconduct', 'Vehicle Damage', 'Route Deviation', 'Other'
    ) NULL,
    childrenInvolved TEXT NOT NULL COMMENT 'List of student IDs or names',
    description TEXT NOT NULL,
    immediateActionTaken TEXT NULL,
    actionTaken TEXT NULL,
    followUpRequired BOOLEAN NOT NULL DEFAULT FALSE,
    followUpCompletedAt TIMESTAMP NULL,
    followUpCompletedByUserId INT NULL,
    resolutionStatus ENUM('open', 'investigating', 'resolved', 'closed') NOT NULL DEFAULT 'open',
    resolutionNotes TEXT NULL,
    plate_number VARCHAR(20) NULL COMMENT 'Normalized vehicle involved',
    numberPlate VARCHAR(20) NULL COMMENT 'Legacy vehicle involved',
    confirmedBy VARCHAR(255) NULL,
    status ENUM('Pending', 'Approved', 'Rejected', 'open', 'investigating', 'resolved', 'closed') NOT NULL DEFAULT 'Pending',
    driverUserId INT NULL COMMENT 'Driver involved (if any)',
    createdByUserId INT NOT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_incident_report_plate FOREIGN KEY (plate_number) REFERENCES vehicles(plate_number) ON DELETE RESTRICT,
    CONSTRAINT fk_incident_report_number_plate FOREIGN KEY (numberPlate) REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_incident_report_driver FOREIGN KEY (driverUserId) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_incident_report_created_by FOREIGN KEY (createdByUserId) REFERENCES users(id) ON DELETE RESTRICT,
    INDEX idx_incident_severity (severityLevel),
    INDEX idx_incident_status (resolutionStatus),
    INDEX idx_incident_escalation (escalationTier),
    INDEX idx_incident_date (incidentDate)
) COMMENT='Reports of accidents, breakdowns, and other incidents';

-- -----------------------------------------------------------------------------
-- 32. complaint_reports
-- Complaints from parents/community about transport services.
-- (CHECK moved to named table-level constraint for TiDB compatibility.)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    complaintNumber VARCHAR(50) NULL UNIQUE,
    reportedBy VARCHAR(255) NULL COMMENT 'Name of complainant',
    requestedBy VARCHAR(255) NULL COMMENT 'Legacy complainant name',
    reporterType ENUM('Parent', 'Driver', 'Assistant', 'Student', 'Staff', 'Community', 'Anonymous') NULL,
    contactPhoneNumber VARCHAR(20) NULL,
    contactEmail VARCHAR(255) NULL,
    plate_number VARCHAR(20) NULL COMMENT 'Vehicle involved (if any)',
    numberPlate VARCHAR(20) NULL COMMENT 'Legacy vehicle involved',
    tripId INT NULL COMMENT 'Trip involved (if any)',
    timing ENUM('Morning', 'Evening', 'Both') NULL,
    tripNumber TINYINT NULL,
    complaintType ENUM(
        'Learner Behavior', 'Driver Conduct', 'Bus Condition', 'Route Issue',
        'Timing Issue', 'Safety Concern', 'Bus Assistant Conduct', 'Learner', 'Driver',
        'Bus', 'Community', 'Bus Assistant', 'Other'
    ) NOT NULL,
    severity ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium',
    learnerName VARCHAR(255) NULL,
    learnerAdmissionNumber VARCHAR(50) NULL,
    details TEXT NOT NULL,
    expectedResolution TEXT NULL,
    status ENUM('submitted', 'under_review', 'escalated', 'resolved', 'closed', 'rejected', 'Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'submitted',
    assignedToUserId INT NULL,
    confirmedBy VARCHAR(255) NULL,
    resolution TEXT NULL,
    resolvedAt TIMESTAMP NULL,
    createdByUserId INT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_trip_number CHECK (tripNumber BETWEEN 1 AND 5),
    CONSTRAINT fk_complaint_report_plate FOREIGN KEY (plate_number) REFERENCES vehicles(plate_number) ON DELETE SET NULL,
    CONSTRAINT fk_complaint_report_number_plate FOREIGN KEY (numberPlate) REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_complaint_report_trip FOREIGN KEY (tripId) REFERENCES trips(id) ON DELETE SET NULL,
    CONSTRAINT fk_complaint_report_assigned_to FOREIGN KEY (assignedToUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_complaint_status (status),
    INDEX idx_complaint_severity (severity),
    INDEX idx_complaint_assigned (assignedToUserId)
) COMMENT='Complaints from parents/community about transport services';

-- -----------------------------------------------------------------------------
-- 33. uploads
-- Uploaded files stored in object storage.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uploads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_key VARCHAR(255) NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_uploads_file_key UNIQUE (file_key),
    CONSTRAINT fk_uploads_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    INDEX idx_uploads_user (user_id)
) COMMENT='Uploaded files stored in object storage';

-- -----------------------------------------------------------------------------
-- 34. incident_report_uploads
-- Incident report attachments.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS incident_report_uploads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    incident_report_id INT NOT NULL,
    upload_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_incident_report_upload UNIQUE (incident_report_id, upload_id),
    CONSTRAINT fk_incident_report_upload_report FOREIGN KEY (incident_report_id)
        REFERENCES incident_reports(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_incident_report_upload_upload FOREIGN KEY (upload_id)
        REFERENCES uploads(id) ON UPDATE CASCADE ON DELETE CASCADE
) COMMENT='Incident report attachments';

-- -----------------------------------------------------------------------------
-- 35. complaint_report_uploads
-- Complaint report attachments.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_report_uploads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    complaint_report_id INT NOT NULL,
    upload_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_complaint_report_upload UNIQUE (complaint_report_id, upload_id),
    CONSTRAINT fk_complaint_report_upload_report FOREIGN KEY (complaint_report_id)
        REFERENCES complaint_reports(id) ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_complaint_report_upload_upload FOREIGN KEY (upload_id)
        REFERENCES uploads(id) ON UPDATE CASCADE ON DELETE CASCADE
) COMMENT='Complaint report attachments';

-- -----------------------------------------------------------------------------
-- 36. fuel_maintenance_requests
-- Fuel and maintenance requests with manager decisions.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fuel_maintenance_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    requestDate DATE NOT NULL,
    requestTime TIME NOT NULL,
    numberPlate VARCHAR(20) NOT NULL,
    currentMileage INT NOT NULL,
    requestType ENUM('Fuel', 'Service', 'Repair and Maintenance', 'Compliance') NOT NULL,
    requestedBy VARCHAR(255) NOT NULL,
    category ENUM(
        'Fuels & Oils', 'Body Works and Body Parts', 'Mechanical', 'Wiring',
        'Puncture & Tires', 'Insurance', 'RSL', 'Inspection / Speed Governors'
    ) NOT NULL,
    description TEXT NOT NULL,
    amount DECIMAL(12,2) NULL,
    confirmedBy VARCHAR(255) NULL,
    confirmedByUserId INT NULL,
    confirmationStatus ENUM('PENDING', 'CONFIRMED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    confirmedAt TIMESTAMP NULL,
    status ENUM('Pending', 'Approved', 'Rejected', 'Completed') NOT NULL DEFAULT 'Pending',
    createdByUserId INT NOT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_fuel_maintenance_plate FOREIGN KEY (numberPlate)
        REFERENCES number_plates(plate_number) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_fuel_maintenance_created_by FOREIGN KEY (createdByUserId)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_fuel_maintenance_confirmed_by FOREIGN KEY (confirmedByUserId)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    INDEX idx_fuel_maintenance_plate (numberPlate),
    INDEX idx_fuel_maintenance_status (status),
    INDEX idx_confirmation_status (confirmationStatus),
    INDEX idx_confirmed_by_user (confirmedByUserId),
    INDEX idx_confirmed_at (confirmedAt)
) COMMENT='Legacy fuel and maintenance requests';

-- -----------------------------------------------------------------------------
-- 37. compliance_documents
-- All compliance documents with versioning and expiry alerts.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS compliance_documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    documentNumber VARCHAR(100) NULL,
    relatedTo VARCHAR(80) NOT NULL DEFAULT 'Driver',
    relatedEntityId INT NULL COMMENT 'ID of the related entity (if any)',
    entityIdentifier VARCHAR(50) NULL COMMENT 'Plate number or staff ID',
    documentType VARCHAR(160) NOT NULL,
    documentCategory ENUM('mandatory', 'recommended', 'optional') NOT NULL DEFAULT 'mandatory',
    validFromDate DATE NOT NULL,
    validToDate DATE NOT NULL,
    issuingAuthority VARCHAR(255) NULL,
    documentReference VARCHAR(255) NULL,
    uploadedBy VARCHAR(255) NOT NULL,
    fileName VARCHAR(255) NOT NULL,
    fileKey VARCHAR(255) NOT NULL COMMENT 'S3 key',
    fileUrl VARCHAR(500) NOT NULL,
    fileSizeBytes INT NULL,
    mimeType VARCHAR(100) NULL,
    version INT NOT NULL DEFAULT 1,
    previousVersionId INT NULL,
    isLatestVersion BOOLEAN NOT NULL DEFAULT TRUE,
    status ENUM('valid', 'expiring_soon', 'expired', 'revoked', 'pending') NOT NULL DEFAULT 'valid',
    alertThresholdDays INT NOT NULL DEFAULT 30,
    verifiedByUserId INT NULL,
    verifiedAt TIMESTAMP NULL,
    notes TEXT NULL,
    createdByUserId INT NOT NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_compliance_document_previous FOREIGN KEY (previousVersionId) REFERENCES compliance_documents(id) ON DELETE SET NULL,
    CONSTRAINT fk_compliance_document_verified_by FOREIGN KEY (verifiedByUserId) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_compliance_document_created_by FOREIGN KEY (createdByUserId) REFERENCES users(id) ON DELETE RESTRICT,
    INDEX idx_compliance_entity (relatedTo, entityIdentifier),
    INDEX idx_compliance_type (documentType),
    INDEX idx_compliance_expiry (validToDate),
    INDEX idx_compliance_status (status),
    INDEX idx_compliance_latest (isLatestVersion)
) COMMENT='All compliance documents with versioning and expiry alerts';

CREATE TABLE IF NOT EXISTS compliance_document_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_key VARCHAR(80) NOT NULL UNIQUE,
    display_name VARCHAR(120) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order SMALLINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS compliance_document_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    category_id INT NOT NULL,
    type_key VARCHAR(120) NOT NULL,
    display_name VARCHAR(160) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order SMALLINT NOT NULL DEFAULT 0,
    UNIQUE KEY uq_compliance_document_type (category_id, type_key),
    CONSTRAINT fk_compliance_document_type_category
        FOREIGN KEY (category_id) REFERENCES compliance_document_categories(id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO compliance_document_categories (category_key, display_name, display_order)
VALUES ('Driver', 'Driver', 1), ('Vehicle', 'Vehicle', 2)
ON DUPLICATE KEY UPDATE
    display_name = VALUES(display_name),
    display_order = VALUES(display_order);

INSERT INTO compliance_document_types (category_id, type_key, display_name, display_order)
SELECT category.id, seed.type_key, seed.display_name, seed.display_order
FROM (
    SELECT 'Driver' AS category_key, 'Driving License' AS type_key, 'Driving License' AS display_name, 1 AS display_order
    UNION ALL SELECT 'Driver', 'PSV', 'PSV', 2
    UNION ALL SELECT 'Driver', 'Police Clearance', 'Police Clearance', 3
    UNION ALL SELECT 'Driver', 'Other', 'Other', 4
    UNION ALL SELECT 'Vehicle', 'Insurance', 'Insurance', 1
    UNION ALL SELECT 'Vehicle', 'NTSA Inspection', 'NTSA Inspection', 2
    UNION ALL SELECT 'Vehicle', 'Speed Governor', 'Speed Governor', 3
    UNION ALL SELECT 'Vehicle', 'RSL', 'RSL', 4
    UNION ALL SELECT 'Vehicle', 'Warranty Certificate', 'Warranty Certificate', 5
    UNION ALL SELECT 'Vehicle', 'Other', 'Other', 6
) seed
JOIN compliance_document_categories category ON category.category_key = seed.category_key
ON DUPLICATE KEY UPDATE
    display_name = VALUES(display_name),
    display_order = VALUES(display_order);

-- -----------------------------------------------------------------------------
-- 38. compliance_alerts
-- Alerts generated by compliance document expiry.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS compliance_alerts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    documentId INT NOT NULL COMMENT 'FK to compliance_documents.id',
    alertType ENUM('expiring_soon', 'expired', 'revoked') NOT NULL,
    severity ENUM('low', 'medium', 'high', 'critical') NOT NULL,
    alertMessage TEXT NOT NULL,
    isAcknowledged BOOLEAN NOT NULL DEFAULT FALSE,
    acknowledgedByUserId INT NULL,
    acknowledgedAt TIMESTAMP NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_alert_document FOREIGN KEY (documentId) REFERENCES compliance_documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_acknowledged_by FOREIGN KEY (acknowledgedByUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_alert_status (isAcknowledged),
    INDEX idx_alert_severity (severity)
) COMMENT='Alerts generated by compliance document expiry';

-- =============================================================================
-- 6.  PARENT REQUESTS, NOTIFICATIONS & EVENT STORE
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 39. parent_transport_requests
-- Parent-initiated requests for route changes or support.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS parent_transport_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    requestNumber VARCHAR(50) NULL UNIQUE,
    parentUserId INT NOT NULL COMMENT 'FK to users.id',
    studentId INT NOT NULL COMMENT 'FK to students.id',
    currentRouteId INT NULL COMMENT 'Current route (if any)',
    requestType ENUM('route_change', 'stop_change', 'schedule_change', 'complaint', 'general_support', 'withdrawal') NOT NULL,
    requestTitle VARCHAR(255) NOT NULL,
    requestDetails TEXT NOT NULL,
    requestedPickupLocation VARCHAR(255) NULL,
    requestedDropoffLocation VARCHAR(255) NULL,
    requestedPickupStopId INT NULL COMMENT 'Proposed new pickup stop',
    requestedDropoffStopId INT NULL,
    preferredRouteId INT NULL,
    preferredEffectiveDate DATE NULL,
    priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
    status ENUM('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'ESCALATED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    managerReviewNotes TEXT NULL,
    reviewedByUserId INT NULL,
    reviewedAt TIMESTAMP NULL,
    parentNotifiedAt TIMESTAMP NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_parent_request_parent FOREIGN KEY (parentUserId) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_parent_request_student FOREIGN KEY (studentId) REFERENCES students(id) ON DELETE RESTRICT,
    CONSTRAINT fk_parent_request_current_route FOREIGN KEY (currentRouteId) REFERENCES routes(id) ON DELETE SET NULL,
    CONSTRAINT fk_parent_request_pickup_stop FOREIGN KEY (requestedPickupStopId) REFERENCES stops(id) ON DELETE SET NULL,
    CONSTRAINT fk_parent_request_dropoff_stop FOREIGN KEY (requestedDropoffStopId) REFERENCES stops(id) ON DELETE SET NULL,
    CONSTRAINT fk_parent_request_preferred_route FOREIGN KEY (preferredRouteId) REFERENCES routes(id) ON DELETE SET NULL,
    CONSTRAINT fk_parent_request_reviewed_by FOREIGN KEY (reviewedByUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_parent_request_status (status),
    INDEX idx_parent_request_parent (parentUserId),
    INDEX idx_parent_request_priority (priority)
) COMMENT='Parent-initiated requests for route changes or support';

-- -----------------------------------------------------------------------------
-- 40. notification_templates
-- Templates for generating notifications.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification_templates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    templateCode VARCHAR(50) NOT NULL UNIQUE,
    templateName VARCHAR(255) NOT NULL,
    eventType ENUM(
        'route_change_approved', 'route_change_rejected', 'trip_started', 'trip_completed',
        'vehicle_breakdown', 'complaint_submitted', 'complaint_resolved', 'incident_reported',
        'document_expiring', 'document_expired', 'attendance_marked', 'student_boarded',
        'student_dropped_off', 'request_received', 'maintenance_due'
    ) NOT NULL,
    channel ENUM('push', 'sms', 'email', 'in_app', 'all') NOT NULL DEFAULT 'in_app',
    subjectTemplate VARCHAR(500) NOT NULL,
    bodyTemplate TEXT NOT NULL,
    actionUrlTemplate VARCHAR(500) NULL,
    isActive BOOLEAN NOT NULL DEFAULT TRUE,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_notification_template_event (eventType, channel)
) COMMENT='Templates for generating notifications';

-- -----------------------------------------------------------------------------
-- 41. notifications
-- Queued and sent notifications.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    templateId INT NULL,
    recipientUserId INT NULL,
    recipientRole ENUM('Parent', 'Driver', 'Bus Assistant', 'Transport Manager', 'School Admin') NULL,
    recipientPhone VARCHAR(20) NULL,
    recipientEmail VARCHAR(255) NULL,
    eventType VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    dataJson JSON NULL,
    actionUrl VARCHAR(500) NULL,
    channel ENUM('push', 'sms', 'email', 'in_app') NOT NULL,
    priority ENUM('low', 'normal', 'high', 'urgent') NOT NULL DEFAULT 'normal',
    status ENUM('pending', 'sent', 'delivered', 'failed', 'read') NOT NULL DEFAULT 'pending',
    sentAt TIMESTAMP NULL,
    deliveredAt TIMESTAMP NULL,
    readAt TIMESTAMP NULL,
    failureReason VARCHAR(500) NULL,
    retryCount INT NOT NULL DEFAULT 0,
    maxRetries INT NOT NULL DEFAULT 3,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_notification_template FOREIGN KEY (templateId) REFERENCES notification_templates(id) ON DELETE SET NULL,
    CONSTRAINT fk_notification_recipient FOREIGN KEY (recipientUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_notification_recipient (recipientUserId, status),
    INDEX idx_notification_status (status, retryCount),
    INDEX idx_notification_event (eventType)
) COMMENT='Queued and sent notifications';

-- -----------------------------------------------------------------------------
-- 42. event_store
-- Event-sourcing log for all domain events.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS event_store (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    eventId VARCHAR(36) NOT NULL UNIQUE COMMENT 'UUID',
    eventType VARCHAR(100) NOT NULL,
    aggregateType VARCHAR(100) NOT NULL,
    aggregateId VARCHAR(50) NOT NULL,
    version INT NOT NULL,
    payload JSON NOT NULL,
    metadata JSON NULL,
    occurredAt TIMESTAMP NOT NULL,
    processedAt TIMESTAMP NULL,
    processedBy VARCHAR(100) NULL,
    isPublished BOOLEAN NOT NULL DEFAULT FALSE,
    publishedAt TIMESTAMP NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_event_aggregate_version UNIQUE (aggregateType, aggregateId, version),
    INDEX idx_event_type (eventType, occurredAt),
    INDEX idx_event_aggregate (aggregateType, aggregateId),
    INDEX idx_event_unpublished (isPublished, createdAt)
) COMMENT='Event-sourcing log for all domain events';

-- =============================================================================
-- 7.  AUDIT LOGGING & SECURITY
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 43. audit_logs
-- Audit trail of all data modifications.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    actorUserId INT NULL,
    actorType ENUM('user', 'system', 'api', 'external') NOT NULL DEFAULT 'user',
    actorIpAddress VARCHAR(45) NULL,
    actorUserAgent VARCHAR(500) NULL,
    sessionId VARCHAR(100) NULL,
    domain VARCHAR(100) NOT NULL,
    entityType VARCHAR(100) NOT NULL,
    entityId VARCHAR(50) NOT NULL,
    action VARCHAR(100) NOT NULL,
    actionDetails VARCHAR(500) NULL,
    previousStateJson LONGTEXT NULL,
    newStateJson LONGTEXT NULL,
    changesSummary JSON NULL,
    severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
    complianceRelevant BOOLEAN NOT NULL DEFAULT FALSE,
    retentionYears INT NOT NULL DEFAULT 7,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_log_actor FOREIGN KEY (actorUserId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_audit_actor (actorUserId, createdAt),
    INDEX idx_audit_entity (entityType, entityId),
    INDEX idx_audit_domain (domain, createdAt),
    INDEX idx_audit_action (action, createdAt),
    INDEX idx_audit_compliance (complianceRelevant, createdAt),
    INDEX idx_audit_created (createdAt)
) COMMENT='Audit trail of all data modifications';

-- -----------------------------------------------------------------------------
-- 43a. audit_log
-- Request-level audit trail for all state-changing API requests.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    method ENUM('POST', 'PUT', 'PATCH', 'DELETE') NOT NULL,
    path VARCHAR(2048) NOT NULL,
    route_name VARCHAR(255) NULL,
    status_code SMALLINT UNSIGNED NOT NULL,
    success BOOLEAN NOT NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(500) NULL,
    request_body JSON NULL,
    resource_id VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_request_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_request_audit_user (user_id),
    INDEX idx_request_audit_created (created_at),
    INDEX idx_request_audit_method (method),
    INDEX idx_request_audit_success (success)
) COMMENT='Audit trail of mutating HTTP requests';

-- -----------------------------------------------------------------------------
-- 44. security_audit_logs
-- Security-related events (logins, password changes, etc.).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS security_audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    userId INT NULL,
    eventType ENUM(
        'login_success', 'login_failure', 'logout', 'password_change',
        'password_reset_request', 'password_reset_complete', 'account_locked',
        'account_unlocked', 'role_changed', 'permission_denied', 'suspicious_activity'
    ) NOT NULL,
    ipAddress VARCHAR(45) NOT NULL,
    userAgent VARCHAR(500) NULL,
    deviceInfo VARCHAR(255) NULL,
    locationInfo VARCHAR(255) NULL,
    success BOOLEAN NOT NULL,
    failureReason VARCHAR(500) NULL,
    metadata JSON NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_security_audit_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_security_audit_user (userId, createdAt),
    INDEX idx_security_audit_event (eventType, createdAt),
    INDEX idx_security_audit_ip (ipAddress, createdAt)
) COMMENT='Security-related events (logins, password changes, etc.)';

-- -----------------------------------------------------------------------------
-- 44a. login_audit_log
-- Dedicated record of every login attempt.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS login_audit_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    identifier VARCHAR(255) NOT NULL,
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(100) NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_login_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_login_audit_user_id (user_id),
    INDEX idx_login_audit_created_at (created_at),
    INDEX idx_login_audit_success (success)
) COMMENT='Audit trail of all login attempts';

-- -----------------------------------------------------------------------------
-- 45. failed_login_attempts
-- Track failed login attempts for security monitoring.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS failed_login_attempts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    usernameOrEmail VARCHAR(255) NOT NULL,
    ipAddress VARCHAR(45) NOT NULL,
    userAgent VARCHAR(500) NULL,
    attemptAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    failureReason VARCHAR(255) NULL,
    INDEX idx_failed_login_username (usernameOrEmail, attemptAt),
    INDEX idx_failed_login_ip (ipAddress, attemptAt)
) COMMENT='Track failed login attempts for security monitoring';

-- =============================================================================
-- 8.  REPORTING & ANALYTICS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 46. analytics_daily_summary
-- Daily aggregated metrics for dashboards.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_daily_summary (
    id INT AUTO_INCREMENT PRIMARY KEY,
    summaryDate DATE NOT NULL,
    totalRoutes INT NOT NULL DEFAULT 0,
    totalTrips INT NOT NULL DEFAULT 0,
    completedTrips INT NOT NULL DEFAULT 0,
    cancelledTrips INT NOT NULL DEFAULT 0,
    totalStudentsTransported INT NOT NULL DEFAULT 0,
    totalDistanceKm DECIMAL(10,2) NOT NULL DEFAULT 0,
    totalFuelLiters DECIMAL(10,2) NOT NULL DEFAULT 0,
    totalFuelCost DECIMAL(12,2) NOT NULL DEFAULT 0,
    totalMaintenanceCost DECIMAL(12,2) NOT NULL DEFAULT 0,
    incidentCount INT NOT NULL DEFAULT 0,
    complaintCount INT NOT NULL DEFAULT 0,
    averageTripDurationMinutes INT NULL,
    driverAttendanceRate DECIMAL(5,2) NULL,
    vehicleUtilizationRate DECIMAL(5,2) NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uq_analytics_date UNIQUE (summaryDate),
    INDEX idx_analytics_date (summaryDate)
) COMMENT='Daily aggregated metrics for dashboards';

-- -----------------------------------------------------------------------------
-- 47. driver_performance_metrics
-- Monthly performance KPIs for drivers.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS driver_performance_metrics (
    id INT AUTO_INCREMENT PRIMARY KEY,
    driverUserId INT NOT NULL,
    metricMonth DATE NOT NULL,
    tripsCompleted INT NOT NULL DEFAULT 0,
    totalDistanceKm DECIMAL(10,2) NOT NULL DEFAULT 0,
    fuelEfficiency DECIMAL(6,2) NULL,
    onTimePercentage DECIMAL(5,2) NULL,
    safetyScore DECIMAL(5,2) NULL,
    incidentCount INT NOT NULL DEFAULT 0,
    complaintCount INT NOT NULL DEFAULT 0,
    attendanceRate DECIMAL(5,2) NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_performance_driver FOREIGN KEY (driverUserId) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT uq_performance_driver_month UNIQUE (driverUserId, metricMonth),
    INDEX idx_performance_month (metricMonth),
    INDEX idx_performance_driver (driverUserId)
) COMMENT='Monthly performance KPIs for drivers';

-- -----------------------------------------------------------------------------
-- 48. vehicle_utilization_metrics
-- Monthly utilization and cost metrics per vehicle.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicle_utilization_metrics (
    id INT AUTO_INCREMENT PRIMARY KEY,
    plate_number VARCHAR(20) NOT NULL,
    metricMonth DATE NOT NULL,
    daysInService INT NOT NULL DEFAULT 0,
    daysInMaintenance INT NOT NULL DEFAULT 0,
    totalTrips INT NOT NULL DEFAULT 0,
    totalDistanceKm DECIMAL(10,2) NOT NULL DEFAULT 0,
    fuelConsumed DECIMAL(10,2) NOT NULL DEFAULT 0,
    fuelCost DECIMAL(12,2) NOT NULL DEFAULT 0,
    maintenanceCost DECIMAL(12,2) NOT NULL DEFAULT 0,
    utilizationRate DECIMAL(5,2) NULL,
    costPerKm DECIMAL(8,2) NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_utilization_plate FOREIGN KEY (plate_number) REFERENCES vehicles(plate_number) ON DELETE CASCADE,
    CONSTRAINT uq_utilization_plate_month UNIQUE (plate_number, metricMonth),
    INDEX idx_utilization_month (metricMonth),
    INDEX idx_utilization_plate (plate_number)
) COMMENT='Monthly utilization and cost metrics per vehicle';

-- -----------------------------------------------------------------------------
-- 49. route_efficiency_metrics
-- Monthly efficiency metrics per route.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_efficiency_metrics (
    id INT AUTO_INCREMENT PRIMARY KEY,
    routeId INT NOT NULL,
    metricMonth DATE NOT NULL,
    tripsCompleted INT NOT NULL DEFAULT 0,
    totalStudentsTransported INT NOT NULL DEFAULT 0,
    averageStudentsPerTrip DECIMAL(5,2) NULL,
    averageTripDurationMinutes INT NULL,
    onTimePercentage DECIMAL(5,2) NULL,
    fuelConsumed DECIMAL(10,2) NOT NULL DEFAULT 0,
    costPerStudent DECIMAL(8,2) NULL,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_efficiency_route FOREIGN KEY (routeId) REFERENCES routes(id) ON DELETE CASCADE,
    CONSTRAINT uq_efficiency_route_month UNIQUE (routeId, metricMonth),
    INDEX idx_efficiency_month (metricMonth),
    INDEX idx_efficiency_route (routeId)
) COMMENT='Monthly efficiency metrics per route';

-- =============================================================================
-- 9.  TRANSPORT CALENDAR & SCHEDULING
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 50. academic_years
-- Academic years for transport scheduling.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS academic_years (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(30) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    INDEX idx_academic_years_range (start_date, end_date)
) COMMENT='Academic years for transport scheduling';

-- -----------------------------------------------------------------------------
-- 51. academic_terms
-- Terms within academic years.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS academic_terms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    academic_year_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    transport_enabled TINYINT(1) DEFAULT 1 COMMENT 'Transport operates during this term?',
    status VARCHAR(30) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE CASCADE,
    INDEX idx_terms_range (start_date, end_date)
) COMMENT='Terms within academic years';

-- -----------------------------------------------------------------------------
-- 52. transport_operating_days
-- Weekday-by-weekday operating status for a year.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transport_operating_days (
    id INT AUTO_INCREMENT PRIMARY KEY,
    academic_year_id INT NULL,
    weekday TINYINT NOT NULL CHECK (weekday >= 0 AND weekday <= 6) COMMENT '0=Sunday, 6=Saturday',
    enabled TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE SET NULL
) COMMENT='Weekday-by-weekday operating status for a year';

-- -----------------------------------------------------------------------------
-- 53. transport_calendar_events
-- Calendar events affecting transport availability.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transport_calendar_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    academic_year_id INT NULL,
    academic_term_id INT NULL,
    name VARCHAR(255) NOT NULL,
    event_type VARCHAR(30) NOT NULL CHECK (event_type IN ('half-term', 'mid-term', 'holiday', 'public-holiday', 'closure', 'makeup', 'exam', 'sports', 'custom')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    transport_enabled TINYINT(1) DEFAULT 0 COMMENT 'Transport runs on these days?',
    description TEXT,
    status VARCHAR(30) DEFAULT 'active',
    created_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (academic_year_id) REFERENCES academic_years(id) ON DELETE SET NULL,
    FOREIGN KEY (academic_term_id) REFERENCES academic_terms(id) ON DELETE SET NULL,
    INDEX idx_calendar_events_dates (start_date, end_date)
) COMMENT='Calendar events affecting transport availability';

-- -----------------------------------------------------------------------------
-- 54. holiday_overrides
-- Date-specific overrides for holidays or special closures.
-- Uses `override_date` instead of the reserved word `date` for safety.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS holiday_overrides (
    id INT AUTO_INCREMENT PRIMARY KEY,
    override_date DATE NOT NULL UNIQUE COMMENT 'The specific calendar date this override applies to',
    name VARCHAR(255) NOT NULL COMMENT 'Human-readable label (e.g., "Mid-term break", "Public holiday")',
    reason TEXT NULL COMMENT 'Optional explanation for the override',
    transport_enabled TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = transport runs; 0 = transport suspended',
    created_by INT NULL COMMENT 'FK to users.id (who created the override)',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_holiday_override_created_by FOREIGN KEY (created_by)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    INDEX idx_holiday_overrides_date (override_date)
) COMMENT='Date-specific overrides for holidays or special closures';

-- -----------------------------------------------------------------------------
-- 55. special_transport_days
-- Days when transport is provided outside the normal schedule.
-- Uses `special_date` instead of the reserved word `date` for consistency
-- with `holiday_overrides.override_date`.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS special_transport_days (
    id INT AUTO_INCREMENT PRIMARY KEY,
    special_date DATE NOT NULL UNIQUE COMMENT 'The specific calendar date transport is provided',
    name VARCHAR(255) NOT NULL COMMENT 'Human-readable label (e.g., "Sports day", "Make-up day")',
    transport_enabled TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = transport runs; 0 = transport suspended',
    description TEXT NULL COMMENT 'Optional details about the special day',
    created_by INT NULL COMMENT 'FK to users.id (who created the entry)',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_special_transport_day_created_by FOREIGN KEY (created_by)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
    INDEX idx_special_transport_days_date (special_date)
) COMMENT='Days when transport is provided outside normal schedule';

-- -----------------------------------------------------------------------------
-- 56. trip_generation_rules
-- Rules for automatically generating daily trips from routes.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trip_generation_rules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    active TINYINT(1) DEFAULT 1,
    rule_json JSON COMMENT 'Rule parameters (e.g., lead time, cancellation policy)',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) COMMENT='Rules for automatically generating daily trips from routes';

-- =============================================================================
-- 10. FLEXIBLE VEHICLE-ROUTE ASSIGNMENTS (Morning/Evening)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 57. vehicle_route_assignments
-- Flexible assignment of vehicle/staff to a route for morning/evening periods.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicle_route_assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    vehicle_plate VARCHAR(20) NOT NULL COMMENT 'FK to vehicles.plate_number',
    route_id INT NOT NULL COMMENT 'FK to routes.id',
    time_period ENUM('Morning', 'Evening', 'Both') NOT NULL DEFAULT 'Both',
    driver_user_id INT NULL COMMENT 'Driver for this period',
    assistant_user_id INT NULL,
    effective_from DATE NOT NULL DEFAULT (CURDATE()),
    effective_to DATE NULL,
    status ENUM('Active', 'Inactive', 'Temporary') NOT NULL DEFAULT 'Active',
    notes TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by_user_id INT NULL,
    INDEX idx_vra_vehicle (vehicle_plate),
    INDEX idx_vra_route (route_id),
    INDEX idx_vra_period (time_period),
    INDEX idx_vra_status (status),
    INDEX idx_vra_effective (effective_from, effective_to),
    UNIQUE KEY uk_vehicle_route_period (vehicle_plate, route_id, time_period, effective_from),
    CONSTRAINT fk_vra_vehicle FOREIGN KEY (vehicle_plate) REFERENCES vehicles(plate_number) ON DELETE RESTRICT,
    CONSTRAINT fk_vra_route FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE RESTRICT,
    CONSTRAINT fk_vra_driver FOREIGN KEY (driver_user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_vra_assistant FOREIGN KEY (assistant_user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_vra_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) COMMENT='Flexible assignment of vehicle/staff to a route for morning/evening periods';

-- -----------------------------------------------------------------------------
-- 58. vehicle_route_assignment_history
-- Audit log for vehicle-route assignment changes.
-- (changed_by_user_id is NOT NULL, so FK uses ON DELETE RESTRICT.)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vehicle_route_assignment_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    assignment_id INT NOT NULL COMMENT 'FK to vehicle_route_assignments.id',
    vehicle_plate VARCHAR(20) NOT NULL,
    route_id INT NOT NULL,
    time_period ENUM('Morning', 'Evening', 'Both') NOT NULL,
    change_type ENUM('created', 'updated', 'deleted', 'reactivated') NOT NULL,
    old_driver_id INT NULL,
    new_driver_id INT NULL,
    old_assistant_id INT NULL,
    new_assistant_id INT NULL,
    old_status VARCHAR(20) NULL,
    new_status VARCHAR(20) NULL,
    old_effective_from DATE NULL,
    new_effective_from DATE NULL,
    old_effective_to DATE NULL,
    new_effective_to DATE NULL,
    change_reason TEXT NULL,
    changed_by_user_id INT NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_vrah_assignment (assignment_id),
    INDEX idx_vrah_vehicle (vehicle_plate),
    INDEX idx_vrah_date (changed_at),
    INDEX idx_vrah_type (change_type),
    CONSTRAINT fk_vrah_assignment FOREIGN KEY (assignment_id)
        REFERENCES vehicle_route_assignments(id) ON DELETE CASCADE,
    CONSTRAINT fk_vrah_changed_by FOREIGN KEY (changed_by_user_id)
        REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT
) COMMENT='Audit log for vehicle-route assignment changes';

-- =============================================================================
-- 11. ADDITIONAL UTILITY TABLES
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 59. settings
-- System settings and configuration.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    setting_key VARCHAR(100) NOT NULL UNIQUE,
    setting_value TEXT NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT NULL,
    data_type ENUM('string', 'number', 'boolean', 'json') NOT NULL DEFAULT 'string',
    is_public BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    updated_by_user_id INT NULL,
    CONSTRAINT fk_settings_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_settings_category (category),
    INDEX idx_settings_key (setting_key)
) COMMENT='System settings and configuration';

-- -----------------------------------------------------------------------------
-- 60. safety_audits
-- Record of safety inspections and audits.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS safety_audits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    scheduled_date DATE NOT NULL,
    conducted_date DATE NULL,
    auditor_id INT NULL,
    status ENUM('Scheduled', 'In Progress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Scheduled',
    findings TEXT NULL,
    recommendations TEXT NULL,
    priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by_user_id INT NULL,
    CONSTRAINT fk_safety_audit_auditor FOREIGN KEY (auditor_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_safety_audit_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_safety_audits_status (status),
    INDEX idx_safety_audits_scheduled_date (scheduled_date),
    INDEX idx_safety_audits_auditor (auditor_id)
) COMMENT='Record of safety inspections and audits';

-- -----------------------------------------------------------------------------
-- 61. violations
-- Track violations and disciplinary actions.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS violations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type VARCHAR(100) NOT NULL COMMENT 'Type of violation (e.g., Speeding, No License)',
    description TEXT NOT NULL,
    reported_by_user_id INT NULL,
    reported_date DATE NOT NULL,
    status ENUM('Pending', 'Under Review', 'Resolved', 'Dismissed') NOT NULL DEFAULT 'Pending',
    severity ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
    action_taken TEXT NULL,
    action_date DATE NULL,
    action_taken_by_user_id INT NULL,
    assigned_to_user_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_violations_reporter FOREIGN KEY (reported_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_violations_action_taker FOREIGN KEY (action_taken_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_violations_assigned FOREIGN KEY (assigned_to_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_violations_status (status),
    INDEX idx_violations_severity (severity),
    INDEX idx_violations_reported_date (reported_date)
) COMMENT='Track violations and disciplinary actions';

-- Emergency contacts and response protocols managed by Transport Managers.
CREATE TABLE IF NOT EXISTS emergency_contacts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    role VARCHAR(100) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    email VARCHAR(255) NULL,
    priority ENUM('High', 'Medium', 'Low') NOT NULL DEFAULT 'Medium',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_emergency_contacts_priority (priority)
) COMMENT='Emergency contacts for transport operations';

CREATE TABLE IF NOT EXISTS emergency_protocols (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    type ENUM('Medical', 'Accident', 'Breakdown', 'Weather', 'Security') NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_emergency_protocols_type (type)
) COMMENT='Emergency response protocols';

-- -----------------------------------------------------------------------------
-- 62. announcements
-- System announcements.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS announcements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    target_audience ENUM('All', 'Staff', 'Parents', 'Drivers', 'Bus Assistants') NOT NULL DEFAULT 'All',
    created_by_user_id INT NOT NULL,
    published_at TIMESTAMP NULL,
    status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Draft',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_announcements_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_announcements_status (status),
    INDEX idx_announcements_target (target_audience)
) COMMENT='System announcements';

-- -----------------------------------------------------------------------------
-- 63. messages
-- Internal messaging between system users.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    sender_id INT NOT NULL,
    receiver_id INT NOT NULL,
    subject VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP NULL,
    status ENUM('Sent', 'Read', 'Archived') NOT NULL DEFAULT 'Sent',
    CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_messages_receiver FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_messages_sender (sender_id),
    INDEX idx_messages_receiver (receiver_id),
    INDEX idx_messages_status (status)
) COMMENT='Internal messaging between system users';

-- -----------------------------------------------------------------------------
-- 64. applied_migrations
-- Applied migration filenames.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS applied_migrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    filename VARCHAR(255) NOT NULL,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_applied_migrations_filename (filename)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Applied migration filenames';

-- =============================================================================
-- END OF CONSOLIDATED SCHEMA (64 TABLES)
-- =============================================================================

SET FOREIGN_KEY_CHECKS = 1;
