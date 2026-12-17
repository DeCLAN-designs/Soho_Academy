const configuredApiBaseUrl =
  import.meta.env.VITE_API_BASE_URL?.trim() ||
  import.meta.env.VITE_API_URL?.trim();
const configuredBackendUrl = import.meta.env.VITE_BACKEND_URL?.trim();
export const API_BASE_URL = (
  configuredApiBaseUrl ||
  `${configuredBackendUrl || "https://soho-academy-backendv1.onrender.com"}/api`
).replace(/\/$/, "");
const AUTH_TOKEN_KEY = "soho_auth_token";

type ApiEnvelope<T> = {
  success: boolean;
  message: string;
  data?: T;
};

type ValidationError = {
  field: string;
  message: string;
};

type ErrorEnvelope = {
  success?: boolean;
  message?: string;
  errors?: ValidationError[];
};

export class ApiError extends Error {
  status: number;
  errors: ValidationError[];

  constructor(message: string, status: number, errors: ValidationError[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

// Import error handling utilities
const isNetworkError = (error: any): boolean => {
  return (
    error instanceof TypeError && 
    (error.message === 'Failed to fetch' || 
     error.message.includes('NetworkError') ||
     error.message.includes('fetch') ||
     error.message.includes('ERR_NETWORK') ||
     error.message.includes('ERR_INTERNET_DISCONNECTED'))
  ) || (
    // Handle DOMException timeout errors
    error instanceof DOMException && error.name === 'TimeoutError'
  )
}

// Clear all authentication data
const clearAuthData = (): void => {
  if (typeof window === 'undefined') return

  const keysToRemove = [
    'soho_auth_token',
    'soho_user_role',
    'soho_user_number_plate',
    'soho_user_first_name',
    'soho_user_last_name',
    'soho_user_profile_photo_url'
  ]

  keysToRemove.forEach(key => {
    localStorage.removeItem(key)
  })
}

// Redirect to login page
const redirectToLogin = (): void => {
  if (typeof window === 'undefined') return

  // Clear auth data first
  clearAuthData()
  
  // Redirect to login page
  window.location.href = '/login'
}

// Enhanced error handler for API calls
const handleApiError = (error: any): void => {
  console.error('API Error:', error)

  // Only an unauthorized response means the stored session is invalid.
  if (error instanceof ApiError && error.status === 401) {
    console.log('Authentication error detected, clearing auth data and redirecting to login')
    redirectToLogin()
  }
}

export type LoginPayload = {
  email: string;
  password: string;
};

export type RegisterPayload = {
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  parentIdType: string;
  parentIdNumber: string;
  numberPlate: string;
  role: string;
  password: string;
};

export type StudentRecord = {
  id: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  grade: string;
  stream: string;
  parentContact: string;
  admissionDate: string | null;
  status: "active" | "withdrawn";
  withdrawalDate: string | null;
  withdrawalReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ParentChildRecord = {
  id: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  grade: string;
  stream: string;
  status: "active" | "withdrawn";
  admissionDate: string | null;
  withdrawalDate: string | null;
};

export type ParentTransportStopRecord = {
  stopId: number;
  stopName: string;
  stopType: string;
  address: string | null;
  landmark: string | null;
};

export type ParentChildRouteRecord = {
  routeId: number;
  routeCode: string;
  routeName: string;
  vehiclePlate: string | null;
  assignedDriver: string | null;
  assignedAssistant: string | null;
};

export type ParentChildAttendanceRecord = {
  id: number;
  tripType: "Morning" | "Evening";
  attendanceDate: string;
  routeCode: string;
  routeName: string;
  stopName: string;
  stopAddress: string | null;
  boardingStatus: string;
  dropoffStatus: string;
  boardedAt: string | null;
  droppedOffAt: string | null;
  notes: string | null;
  departureTime: string | null;
};

export type ParentChildTransportRecord = {
  studentId: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  grade: string;
  stream: string;
  status: "active" | "withdrawn";
  route: ParentChildRouteRecord | null;
  pickupStop: ParentTransportStopRecord | null;
  dropoffStop: ParentTransportStopRecord | null;
  todayAttendance: ParentChildAttendanceRecord[];
  recentAttendance: ParentChildAttendanceRecord[];
};

export type StaffTripRecord = {
  id: number;
  tripId: string;
  routeId: number;
  routeCode: string;
  routeName: string;
  vehiclePlate: string;
  driverName: string;
  assistantName: string;
  departureTime: string;
  tripWave: 1 | 2 | 3;
  status: string;
  actualReturnTime: string | null;
  tripType: "Morning" | "Evening";
  stopsCompleted: number;
  totalStops: number;
};

export type StaffAttendanceSummary = {
  total: number;
  boarded: number;
  absent: number;
  missedPickup: number;
  parentPickup: number;
  droppedOff: number;
  pendingDropoff: number;
};

export type StaffAttendanceRecord = {
  id: number;
  student_id: number;
  student_name: string;
  admission_number: string;
  grade: string;
  stream: string;
  stop_name: string;
  stop_id: number;
  trip_id: number;
  trip_type: "Morning" | "Evening";
  boarding_status: "Boarded" | "Absent" | "Missed Pickup" | "Parent Pickup";
  dropoff_status: "Dropped Off" | "Not Dropped" | "Parent Pickup" | "Pending";
  boarded_at: string | null;
  dropped_off_at: string | null;
  confirmed_by: string | null;
  notes: string | null;
  attendance_date: string;
};

export type StaffTodayOverview = {
  trips: StaffTripRecord[];
  summary: {
    tripCount: number;
    totalStudents: number;
    boarded: number;
    droppedOff: number;
    pendingDropoff: number;
  };
};

export type UpdateStaffAttendancePayload = {
  boarding_status?: StaffAttendanceRecord["boarding_status"];
  dropoff_status?: StaffAttendanceRecord["dropoff_status"];
  notes?: string | null;
};

export type ParentTransportRequestType =
  | "route_change"
  | "complaint"
  | "general_support";

export type ParentTransportRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED";

export type ParentTransportRequestRecord = {
  id: number;
  parentUserId: number;
  parentName: string | null;
  parentEmail: string | null;
  studentId: number;
  studentName: string;
  admissionNumber: string;
  grade: string;
  stream: string;
  currentRouteId: number | null;
  currentRouteCode: string | null;
  currentRouteName: string | null;
  requestType: ParentTransportRequestType;
  requestTitle: string;
  requestDetails: string;
  requestedPickupLocation: string | null;
  requestedDropoffLocation: string | null;
  preferredEffectiveDate: string | null;
  status: ParentTransportRequestStatus;
  managerReviewNotes: string | null;
  reviewedByUserId: number | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AuditLogRecord = {
  id: number;
  actorUserId: number | null;
  actorName: string | null;
  actorRole: string | null;
  domain: string;
  entityType: string;
  entityId: number;
  action: string;
  previousState: unknown;
  newState: unknown;
  createdAt: string;
};

export type ParentTransportRequestDetailRecord = {
  request: ParentTransportRequestRecord;
  auditLogs: AuditLogRecord[];
};

export type CreateParentTransportRequestPayload = {
  studentId: number;
  requestType: ParentTransportRequestType;
  requestTitle: string;
  requestDetails: string;
  requestedPickupLocation?: string | null;
  requestedDropoffLocation?: string | null;
  preferredEffectiveDate?: string | null;
};

export type ReviewParentTransportRequestPayload = {
  status: Extract<ParentTransportRequestStatus, "APPROVED" | "REJECTED">;
  managerReviewNotes?: string | null;
};

export type ParentContactChangeRecord = {
  id: number;
  studentId: number;
  studentName: string;
  previousContact: string;
  newContact: string;
  changedByUserId: number;
  changedAt: string;
};

export type StudentDashboardData = {
  students: StudentRecord[];
  admissions: StudentRecord[];
  withdrawals: StudentRecord[];
  parentContactChanges: ParentContactChangeRecord[];
  summary: {
    totalStudents: number;
    activeStudents: number;
    withdrawnStudents: number;
  };
};

export type CreateStudentAdmissionPayload = {
  admissionNumber: string;
  firstName: string;
  lastName: string;
  grade: string;
  stream: string;
  parentContact: string;
  parentIdType: string;
  parentIdNumber: string;
  admissionDate?: string;
};

export type UpdateStudentParentContactPayload = {
  parentContact: string;
};

export type UpdateStudentParentIdentifierPayload = {
  parentIdType: string;
  parentIdNumber: string;
};

export type WithdrawStudentPayload = {
  withdrawalDate?: string;
  withdrawalReason?: string;
};

export type UpdateStudentMasterDataPayload = {
  admissionNumber?: string;
  firstName?: string;
  lastName?: string;
  grade?: string;
  stream?: string;
  admissionDate?: string;
};

export type FuelMaintenanceRequestType =
  | "Fuel"
  | "Service"
  | "Repair and Maintenance"
  | "Compliance";

export type FuelMaintenanceCategory =
  | "Fuels & Oils"
  | "Body Works and Body Parts"
  | "Mechanical"
  | "Wiring"
  | "Puncture & Tires"
  | "Insurance"
  | "RSL"
  | "Inspection / Speed Governors";

export type FuelMaintenanceRequestStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Completed";

export type CreateFuelMaintenanceRequestPayload = {
  requestDate: string;
  requestTime: string;
  numberPlate: string;
  currentMileage: number;
  requestType: FuelMaintenanceRequestType;
  category: FuelMaintenanceCategory;
  description: string;
  amount?: number;
};

export type UpdateFuelMaintenanceRequestPayload = CreateFuelMaintenanceRequestPayload;

export type UpdateFuelMaintenanceRequestStatusPayload = {
  status: FuelMaintenanceRequestStatus;
};

export type FuelMaintenanceRequestRecord = {
  id: number;
  requestDate: string;
  requestTime: string;
  numberPlate: string;
  currentMileage: number;
  requestType: FuelMaintenanceRequestType;
  requestedBy: string;
  category: FuelMaintenanceCategory;
  description: string;
  amount: number | null;
  status: FuelMaintenanceRequestStatus;
  reviewedByUserId: number | null;
  reviewedByName: string | null;
  decisionAt: string | null;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
};

export type IncidentUploadRecord = {
  id: number;
  userId: number;
  fileName: string;
  fileKey: string;
  fileUrl: string;
  createdAt: string;
};

export type DriverIncidentReportRecord = {
  id: number;
  incidentDate: string;
  incidentTime: string;
  pointOfIncident: string;
  childrenInvolved: string;
  description: string;
  actionTaken: string;
  numberPlate: string;
  status: "Pending" | "Approved" | "Rejected";
  confirmedBy: string | null;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
  uploads: IncidentUploadRecord[];
  // Additional fields that might be in the response
  incidentType?: string;
  location?: string;
  date?: string;
};

export type ComplaintTiming = "Morning" | "Evening";

export type ComplaintType =
  | "Learner"
  | "Driver"
  | "Bus"
  | "Community"
  | "Bus Assistant"
  | "Other";

export type ComplaintAttachmentRecord = {
  id: number;
  userId: number;
  fileName: string;
  fileKey: string;
  fileUrl: string;
  createdAt: string;
};

export type DriverComplaintFormMeta = {
  requestedBy: string;
  contactPhoneNumber: string;
  numberPlates: string[];
  assignedNumberPlate: string | null;
  timingOptions: ComplaintTiming[];
  tripNumbers: number[];
  complaintTypes: ComplaintType[];
};

export type DriverComplaintReportRecord = {
  id: number;
  requestedBy: string;
  contactPhoneNumber: string;
  numberPlate: string;
  timing: ComplaintTiming;
  tripNumber: number;
  complaintType: ComplaintType;
  learnerName: string | null;
  details: string;
  status: "Pending" | "Approved" | "Rejected";
  confirmedBy: string | null;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
  attachment: ComplaintAttachmentRecord | null;
};

export type ComplianceDocumentRelatedTo = string;
export type ComplianceDocumentType = string;

export type ComplianceDocumentTypeOption = {
  value: string;
  label: string;
};

export type ComplianceDocumentCategoryOption = {
  value: string;
  label: string;
  documentTypes: ComplianceDocumentTypeOption[];
};

export type DriverComplianceDocumentRecord = {
  id: number;
  relatedTo: ComplianceDocumentRelatedTo;
  documentType: ComplianceDocumentType;
  validFromDate: string;
  validToDate: string;
  uploadedBy: string;
  fileName: string;
  fileKey: string;
  fileUrl: string;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
};

export type ComplianceExpiryAlertRecord = {
  id: number;
  relatedTo: string;
  documentType: string;
  validToDate: string;
  uploadedBy: string;
  fileName: string;
  fileUrl: string;
  daysRemaining: number;
  urgency: "warning" | "upcoming";
};

export type AuthenticatedUserRecord = {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  role: string;
  numberPlate: string | null;
  profilePhotoUrl: string | null;
  mustChangePassword: boolean;
};

export type AuthenticatedSessionRecord = {
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  role: string;
  token: string;
  numberPlate: string | null;
  profilePhotoUrl: string | null;
  mustChangePassword: boolean;
};

export type RouteStatus = "Active" | "Inactive" | "Draft";

export type RouteRecord = {
  id: number;
  routeId: string;
  routeName: string;
  description: string | null;
  vehiclePlate: string | null;
  vehicleModel: string | null;
  assignedDriver: string | null;
  assignedAssistant: string | null;
  totalStops: number;
  status: RouteStatus;
  createdAt: string;
  updatedAt: string;
};

export type RoutePayload = {
  routeId?: string;
  routeName: string;
  description?: string | null;
  vehiclePlate?: string | null;
  vehicleModel?: string | null;
  assignedDriver?: string | null;
  assignedAssistant?: string | null;
  totalStops?: number;
  status?: RouteStatus;
};

export type UserRecord = AuthenticatedUserRecord;

export type NumberPlateRecord = {
  id: number;
  plate_number: string;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
};

export const apiUrl = (path: string) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

const getAccessToken = () => {
  if (typeof window === "undefined") {
    return "";
  }

  return window.localStorage.getItem(AUTH_TOKEN_KEY)?.trim() || "";
};

const buildHeaders = (isJsonPayload = false) => {
  const headers: Record<string, string> = {};

  if (isJsonPayload) {
    headers["Content-Type"] = "application/json";
  }

  const token = getAccessToken();

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const parsePayload = async (response: Response) => {
  const body = await response.text();
  if (!body) {
    return null;
  }

  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
};

const readMessage = (payload: unknown) => {
  if (
    payload &&
    typeof payload === "object" &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }

  return null;
};

const enhancedFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  try {
    const response = await fetch(url, {
      ...options,
      // Increase timeout to 30 seconds for better reliability
      signal: AbortSignal.timeout(30000) // 30 second timeout
    })

    return response
  } catch (error) {
    console.error('Fetch error:', error)
    
    // Handle timeout errors specifically
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Request timed out. Please check your internet connection and try again.')
    }
    
    // Handle network errors
    if (isNetworkError(error)) {
      throw new Error('Network connection failed. Server might be down or unavailable.')
    }
    
    throw error
  }
}

const post = async <TPayload, TResponse>(
  path: string,
  payload: TPayload
): Promise<ApiEnvelope<TResponse>> => {
  try {
    const response = await enhancedFetch(apiUrl(path), {
      method: "POST",
      headers: buildHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    const parsedPayload = await parsePayload(response);

    if (!response.ok) {
      const errorPayload =
        parsedPayload && typeof parsedPayload === "object"
          ? (parsedPayload as ErrorEnvelope)
          : null;
      const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
      const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
      const message =
        firstValidationMessage ||
        readMessage(parsedPayload) ||
        `Request failed with status ${response.status}.`;

      const apiError = new ApiError(message, response.status, errors);
      handleApiError(apiError);
      throw apiError;
    }

    if (!parsedPayload || typeof parsedPayload !== "object") {
      throw new Error("Invalid response from server.");
    }

    return parsedPayload as ApiEnvelope<TResponse>;
  } catch (error) {
    handleApiError(error);
    throw error;
  }
};

const postFormData = async <TResponse>(
  path: string,
  payload: FormData
): Promise<ApiEnvelope<TResponse>> => {
  try {
    const response = await enhancedFetch(apiUrl(path), {
      method: "POST",
      headers: buildHeaders(false),
      credentials: "include",
      body: payload,
    });

    const parsedPayload = await parsePayload(response);

    if (!response.ok) {
      const errorPayload =
        parsedPayload && typeof parsedPayload === "object"
          ? (parsedPayload as ErrorEnvelope)
          : null;
      const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
      const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
      const message =
        firstValidationMessage ||
        readMessage(parsedPayload) ||
        `Request failed with status ${response.status}.`;

      const apiError = new ApiError(message, response.status, errors);
      handleApiError(apiError);
      throw apiError;
    }

    if (!parsedPayload || typeof parsedPayload !== "object") {
      throw new Error("Invalid response from server.");
    }

    return parsedPayload as ApiEnvelope<TResponse>;
  } catch (error) {
    handleApiError(error);
    throw error;
  }
};

const patch = async <TPayload, TResponse>(
  path: string,
  payload: TPayload
): Promise<ApiEnvelope<TResponse>> => {
  try {
    const response = await enhancedFetch(apiUrl(path), {
      method: "PATCH",
      headers: buildHeaders(true),
      credentials: "include",
      body: JSON.stringify(payload),
    });

    const parsedPayload = await parsePayload(response);

    if (!response.ok) {
      const errorPayload =
        parsedPayload && typeof parsedPayload === "object"
          ? (parsedPayload as ErrorEnvelope)
          : null;
      const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
      const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
      const message =
        firstValidationMessage ||
        readMessage(parsedPayload) ||
        `Request failed with status ${response.status}.`;

      const apiError = new ApiError(message, response.status, errors);
      handleApiError(apiError);
      throw apiError;
    }

    if (!parsedPayload || typeof parsedPayload !== "object") {
      throw new Error("Invalid response from server.");
    }

    return parsedPayload as ApiEnvelope<TResponse>;
  } catch (error) {
    handleApiError(error);
    throw error;
  }
};

const patchFormData = async <TResponse>(
  path: string,
  payload: FormData
): Promise<ApiEnvelope<TResponse>> => {
  try {
    const response = await enhancedFetch(apiUrl(path), {
      method: "PATCH",
      headers: buildHeaders(false),
      credentials: "include",
      body: payload,
    });

    const parsedPayload = await parsePayload(response);

    if (!response.ok) {
      const errorPayload =
        parsedPayload && typeof parsedPayload === "object"
          ? (parsedPayload as ErrorEnvelope)
          : null;
      const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
      const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
      const message =
        firstValidationMessage ||
        readMessage(parsedPayload) ||
        `Request failed with status ${response.status}.`;

      const apiError = new ApiError(message, response.status, errors);
      handleApiError(apiError);
      throw apiError;
    }

    if (!parsedPayload || typeof parsedPayload !== "object") {
      throw new Error("Invalid response from server.");
    }

    return parsedPayload as ApiEnvelope<TResponse>;
  } catch (error) {
    handleApiError(error);
    throw error;
  }
};

const put = async <TPayload, TResponse>(
  path: string,
  payload: TPayload
): Promise<ApiEnvelope<TResponse>> => {
  const response = await fetch(apiUrl(path), {
    method: "PUT",
    headers: buildHeaders(true),
    credentials: "include",
    body: JSON.stringify(payload),
  });

  const parsedPayload = await parsePayload(response);

  if (!response.ok) {
    const errorPayload =
      parsedPayload && typeof parsedPayload === "object"
        ? (parsedPayload as ErrorEnvelope)
        : null;
    const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
    const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
    const message =
      firstValidationMessage ||
      readMessage(parsedPayload) ||
      `Request failed with status ${response.status}.`;

    throw new ApiError(message, response.status, errors);
  }

  if (!parsedPayload || typeof parsedPayload !== "object") {
    throw new Error("Invalid response from server.");
  }

  return parsedPayload as ApiEnvelope<TResponse>;
};

const get = async <TResponse>(path: string): Promise<ApiEnvelope<TResponse>> => {
  try {
    const response = await enhancedFetch(apiUrl(path), {
      method: "GET",
      headers: buildHeaders(false),
      credentials: "include",
      // Avoid HTTP cache revalidation (304) for API endpoints.
      cache: "no-store",
    });

    const parsedPayload = await parsePayload(response);

    if (!response.ok) {
      const errorPayload =
        parsedPayload && typeof parsedPayload === "object"
          ? (parsedPayload as ErrorEnvelope)
          : null;
      const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
      const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
      const message =
        firstValidationMessage ||
        readMessage(parsedPayload) ||
        `Request failed with status ${response.status}.`;

      const apiError = new ApiError(message, response.status, errors);
      handleApiError(apiError);
      throw apiError;
    }

    if (!parsedPayload || typeof parsedPayload !== "object") {
      throw new Error("Invalid response from server.");
    }

    return parsedPayload as ApiEnvelope<TResponse>;
  } catch (error) {
    handleApiError(error);
    throw error;
  }
};

const getRaw = async <TResponse>(path: string): Promise<TResponse> => {
  const response = await fetch(apiUrl(path), {
    method: "GET",
    headers: buildHeaders(false),
    credentials: "include",
    cache: "no-store",
  });

  const parsedPayload = await parsePayload(response);

  if (!response.ok) {
    const errorPayload =
      parsedPayload && typeof parsedPayload === "object"
        ? (parsedPayload as ErrorEnvelope)
        : null;
    const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
    const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
    const message =
      firstValidationMessage ||
      readMessage(parsedPayload) ||
      `Request failed with status ${response.status}.`;

    throw new ApiError(message, response.status, errors);
  }

  if (parsedPayload === null || typeof parsedPayload !== "object") {
    throw new Error("Invalid response from server.");
  }

  return parsedPayload as TResponse;
};

const del = async <TResponse>(path: string): Promise<ApiEnvelope<TResponse>> => {
  const response = await fetch(apiUrl(path), {
    method: "DELETE",
    headers: buildHeaders(false),
    credentials: "include",
  });

  const parsedPayload = await parsePayload(response);

  if (!response.ok) {
    const errorPayload =
      parsedPayload && typeof parsedPayload === "object"
        ? (parsedPayload as ErrorEnvelope)
        : null;
    const errors = Array.isArray(errorPayload?.errors) ? errorPayload.errors : [];
    const firstValidationMessage = errors.length > 0 ? errors[0].message : null;
    const message =
      firstValidationMessage ||
      readMessage(parsedPayload) ||
      `Request failed with status ${response.status}.`;

    throw new ApiError(message, response.status, errors);
  }

  if (!parsedPayload || typeof parsedPayload !== "object") {
    throw new Error("Invalid response from server.");
  }

  return parsedPayload as ApiEnvelope<TResponse>;
};

export const authApi = {
  login: (payload: LoginPayload) =>
    post<LoginPayload, AuthenticatedSessionRecord>("/auth/login", payload),
  changeFirstLoginPassword: (payload: { newPassword: string }) =>
    post<{ newPassword: string }, AuthenticatedSessionRecord>(
      "/auth/first-login-password",
      payload
    ),
  register: (payload: RegisterPayload) =>
    post<RegisterPayload, { email: string; role: string }>(
      "/auth/register",
      payload
    ),
  getNumberPlates: () =>
    get<{ numberPlates: string[] }>("/auth/number-plates"),
  me: () =>
    get<AuthenticatedUserRecord>("/auth/me"),
  updateProfile: (payload: FormData) =>
    patchFormData<{ user: AuthenticatedUserRecord }>("/auth/profile", payload),
  logout: () =>
    post<Record<string, never>, Record<string, never>>("/auth/logout", {}),
};

export const fleetApi = {
  getNumberPlates: () => getRaw<NumberPlateRecord[]>("/number-plates"),
  getActiveNumberPlates: () => getRaw<NumberPlateRecord[]>("/number-plates/active"),
};

export const routeApi = {
  getRoutes: () => get<{ routes: RouteRecord[] }>("/routes"),
  createRoute: (payload: RoutePayload) =>
    post<RoutePayload, { route: RouteRecord }>("/routes", payload),
  updateRoute: (
    routeId: number,
    payload: Partial<RoutePayload>
  ) => put<Partial<RoutePayload>, { route: RouteRecord }>(
    `/routes/${routeId}`,
    payload
  ),
  updateRouteStatus: (routeId: number, status: RouteStatus) =>
    patch<{ status: RouteStatus }, { route: RouteRecord }>(
      `/routes/${routeId}/status`,
      { status }
    ),
  deleteRoute: (routeId: number) =>
    del<Record<string, never>>(`/routes/${routeId}`),
};

export const usersApi = {
  getUsers: (role?: string) =>
    get<{ users: UserRecord[] }>(
      role ? `/users?role=${encodeURIComponent(role)}` : "/users"
    ),
};

export const studentApi = {
  getDashboardData: () => get<StudentDashboardData>("/students"),
  createAdmission: (payload: CreateStudentAdmissionPayload) =>
    post<CreateStudentAdmissionPayload, { student: StudentRecord }>(
      "/students/admissions",
      payload
    ),
  updateParentContact: (
    studentId: number,
    payload: UpdateStudentParentContactPayload
  ) =>
    patch<UpdateStudentParentContactPayload, { student: StudentRecord }>(
      `/students/${studentId}/parent-contact`,
      payload
    ),
  updateParentIdentifier: (
    studentId: number,
    payload: UpdateStudentParentIdentifierPayload
  ) =>
    patch<
      UpdateStudentParentIdentifierPayload,
      { student: StudentRecord }
    >(`/students/${studentId}/parent-identifier`, payload),
  withdrawStudent: (studentId: number, payload: WithdrawStudentPayload) =>
    patch<WithdrawStudentPayload, { student: StudentRecord }>(
      `/students/${studentId}/withdrawal`,
      payload
    ),
  updateMasterData: (studentId: number, payload: UpdateStudentMasterDataPayload) =>
    patch<UpdateStudentMasterDataPayload, { student: StudentRecord }>(
      `/students/${studentId}/master-data`,
      payload
    ),
};

export const parentApi = {
  getChildren: () => get<{ children: ParentChildRecord[] }>("/parent/children"),
  getChildrenTransport: () =>
    get<{ children: ParentChildTransportRecord[] }>("/parent/children/transport"),
  getTransportRequests: () =>
    get<{ requests: ParentTransportRequestRecord[] }>("/parent/transport-requests"),
  getTransportRequest: (requestId: number) =>
    get<ParentTransportRequestDetailRecord>(`/parent/transport-requests/${requestId}`),
  createTransportRequest: (payload: CreateParentTransportRequestPayload) =>
    post<CreateParentTransportRequestPayload, ParentTransportRequestDetailRecord>(
      "/parent/transport-requests",
      payload
    ),
};

export const staffApi = {
  getTodayOverview: () => get<StaffTodayOverview>("/staff/overview/today"),
  updateTripStatus: (tripId: number, status: string) =>
    post<{ status: string }, StaffTripRecord>(`/trips/${tripId}/status`, { status }),
  getTrips: (date?: string) =>
    get<{ trips: StaffTripRecord[] }>(
      date ? `/staff/trips?date=${encodeURIComponent(date)}` : "/staff/trips"
    ),
  getTripAttendance: (tripId: number) =>
    get<{ attendance: StaffAttendanceRecord[]; summary: StaffAttendanceSummary }>(
      `/staff/trips/${tripId}/attendance`
    ),
  updateAttendance: (attendanceId: number, payload: UpdateStaffAttendancePayload) =>
    patch<UpdateStaffAttendancePayload, { attendance: StaffAttendanceRecord }>(
      `/staff/attendance/${attendanceId}`,
      payload
    ),
};

export const fuelMaintenanceApi = {
  getRequests: () =>
    get<{ requests: FuelMaintenanceRequestRecord[] }>("/fuel-maintenance/requests"),
  getRequest: (requestId: number) =>
    get<{ request: FuelMaintenanceRequestRecord }>(
      `/fuel-maintenance/requests/${requestId}`
    ),
  createRequest: (payload: CreateFuelMaintenanceRequestPayload) =>
    post<CreateFuelMaintenanceRequestPayload, { request: FuelMaintenanceRequestRecord }>(
      "/fuel-maintenance/requests",
      payload
    ),
  updateRequest: (requestId: number, payload: UpdateFuelMaintenanceRequestPayload) =>
    put<UpdateFuelMaintenanceRequestPayload, { request: FuelMaintenanceRequestRecord }>(
      `/fuel-maintenance/requests/${requestId}`,
      payload
    ),
  updateRequestStatus: (
    requestId: number,
    payload: UpdateFuelMaintenanceRequestStatusPayload
  ) =>
    patch<
      UpdateFuelMaintenanceRequestStatusPayload,
      { request: FuelMaintenanceRequestRecord }
    >(`/fuel-maintenance/requests/${requestId}/status`, payload),
  deleteRequest: (requestId: number) =>
    del<{ request: FuelMaintenanceRequestRecord }>(
      `/fuel-maintenance/requests/${requestId}`
    ),
};

export const driverIncidentApi = {
  getReports: () => get<{ reports: DriverIncidentReportRecord[] }>("/incidents/reports"),
  getAllReports: () => get<{ reports: DriverIncidentReportRecord[] }>("/incidents/all/reports"),
  createReport: (payload: FormData) =>
    postFormData<{ report: DriverIncidentReportRecord }>("/incidents/reports", payload),
};

export const driverComplaintApi = {
  getMeta: () => get<DriverComplaintFormMeta>("/complaints/meta"),
  getReports: () => get<{ reports: DriverComplaintReportRecord[] }>("/complaints/reports"),
  createReport: (payload: FormData) =>
    postFormData<{ report: DriverComplaintReportRecord }>("/complaints/reports", payload),
};

export const driverComplianceDocumentApi = {
  getOptions: () =>
    get<{ categories: ComplianceDocumentCategoryOption[] }>("/compliance-documents/options"),
  getDocuments: () =>
    get<{ documents: DriverComplianceDocumentRecord[] }>("/compliance-documents/documents"),
  createDocument: (payload: FormData) =>
    postFormData<{ document: DriverComplianceDocumentRecord }>(
      "/compliance-documents/documents",
      payload
    ),
};

export const complianceExpiryApi = {
  getAlerts: () =>
    get<{ documents: ComplianceExpiryAlertRecord[]; warningCount: number }>(
      "/transport-manager/reports/compliance-expiry"
    ),
};

export type TransportVehicleRecord = {
  plateNumber: string;
  capacity: number;
  insuranceExpiryDate: string | null;
  inspectionExpiryDate: string | null;
  status: "active" | "inactive";
};

export type VehicleMaintenanceRecord = {
  plateNumber: string;
  status: string | null;
  model: string | null;
  lastService: string | null;
  mileage: number | null;
};

export type TransportStaffRecord = {
  id: number;
  firstName: string;
  lastName: string;
  role: string;
  phoneNumber: string;
};

export type TransportStudentRecord = {
  id: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  grade: string;
  stream: string;
};

export type RouteStopPayload = {
  stopType: "pickup" | "dropoff";
  stopOrder: number;
  location: string; // This maps to locationName in database
  timeAllocation?: string | null; // This maps to scheduledTime in database
};

export type CreateRoutePayload = {
  routeCode: string;
  routeName: string;
  routeDate: string;
  startTime: string;
  endTime: string;
  stops: RouteStopPayload[];
};

export type TransportManagerRouteRecord = {
  id: number;
  routeCode: string;
  routeName: string;
  routeDate: string | null;
  startTime: string | null;
  endTime: string | null;
  status: "active" | "inactive" | "completed";
  createdAt?: string; // Made optional since it might not exist in all schemas
  updatedAt?: string;
  createdByUserId?: number;
  stops?: RouteStopPayload[];
};

export type AssignVehicleStaffPayload = {
  numberPlate: string;
  driverUserId: number;
  assistantUserId?: number | null;
};

export type AssignStudentsPayload = {
  studentIds: number[];
};

export type TripStatus = "scheduled" | "started" | "in_progress" | "completed";

export type TripRecord = {
  id: number;
  routeId: number;
  routeAssignmentId: number;
  routeCode: string;
  routeName: string;
  routeDate: string | null;
  startTime: string | null;
  endTime: string | null;
  tripDate: string | null;
  scheduledStartTime: string | null;
  trip_type: "Morning" | "Evening";
  numberPlate: string;
  driverUserId: number;
  assistantUserId: number | null;
  driverName: string | null;
  assistantName: string | null;
  status: TripStatus;
  totalStudents: number;
  boardedStudents: number;
  droppedOffStudents: number;
  startedAt: string | null;
  inProgressAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type TripAttendanceRecord = {
  studentId: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  grade: string;
  stream: string;
  boardingStatus: "not_boarded" | "boarded" | "dropped_off";
  boardedAt: string | null;
  droppedOffAt: string | null;
};

export type TripEventRecord = {
  id: number;
  eventType: "scheduled" | "started" | "in_progress" | "completed" | "attendance_updated";
  description: string;
  actorUserId: number | null;
  actorName: string | null;
  actorRole: string | null;
  createdAt: string;
};

export type TripDetailRecord = {
  trip: TripRecord;
  attendance: TripAttendanceRecord[];
  events: TripEventRecord[];
};

export type UpdateTripStatusPayload = {
  status: Extract<TripStatus, "started" | "in_progress" | "completed">;
};

export type UpdateTripAttendancePayload = {
  boardingStatus: "boarded" | "dropped_off";
};

export type AcademicYearRecord = {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
};

export type AcademicTermRecord = {
  id: number;
  academic_year_id: number;
  name: string;
  start_date: string;
  end_date: string;
  transport_enabled: boolean;
  status?: string;
};

export type CalendarEventRecord = {
  id: number;
  academic_year_id?: number;
  academic_term_id?: number;
  name: string;
  event_type: string;
  start_date: string;
  end_date: string;
  transport_enabled: boolean;
  description?: string;
};

export type TransportAvailabilityRecord = {
  transportEnabled: boolean;
  source?: string;
};

export type CreateAcademicYearPayload = {
  name: string;
  startDate: string;
  endDate: string;
};

export type UpdateAcademicYearPayload = {
  name?: string;
  startDate?: string;
  endDate?: string;
};

export type CreateAcademicTermPayload = {
  academicYearId: number;
  name: string;
  startDate: string;
  endDate: string;
  transportEnabled: boolean;
};

export type UpdateAcademicTermPayload = {
  academicYearId?: number;
  name?: string;
  startDate?: string;
  endDate?: string;
  transportEnabled?: boolean;
};

export type CreateCalendarEventPayload = {
  academicYearId?: number;
  academicTermId?: number;
  name: string;
  eventType: string;
  startDate: string;
  endDate: string;
  transportEnabled: boolean;
  description?: string;
};

export type UpdateCalendarEventPayload = {
  academicYearId?: number;
  academicTermId?: number;
  name?: string;
  eventType?: string;
  startDate?: string;
  endDate?: string;
  transportEnabled?: boolean;
  description?: string;
};

export const transportManagerApi = {
  getRoutes: () => get<{ routes: TransportManagerRouteRecord[] }>("/transport-manager/routes"),
  getVehicles: () =>
    get<{ vehicles: TransportVehicleRecord[] }>("/transport-manager/vehicles"),
  getFleetVehicles: () => getRaw<{ vehicles: TransportVehicleRecord[] }>("/transport-manager/vehicles"),
  getVehicleDetails: () => getRaw<VehicleMaintenanceRecord[]>("/vehicle-details"),
  getStaff: () => get<{ staff: TransportStaffRecord[] }>("/transport-manager/staff"),
  getStudents: () =>
    get<{ students: TransportStudentRecord[] }>("/transport-manager/students"),
  getTrips: (params?: { trip_type?: "Morning" | "Evening"; date?: string }) => 
    get<{ trips: TripRecord[] }>("/transport-manager/trips", params as Record<string, string>),
  getTrip: (tripId: number) =>
    get<TripDetailRecord>(`/transport-manager/trips/${tripId}`),
  getParentRequests: () =>
    get<{ requests: ParentTransportRequestRecord[] }>("/transport-manager/parent-requests"),
  getParentRequest: (requestId: number) =>
    get<ParentTransportRequestDetailRecord>(
      `/transport-manager/parent-requests/${requestId}`
    ),
  getComplianceExpiryAlerts: () =>
    get<{ documents: ComplianceExpiryAlertRecord[]; warningCount: number }>(
      "/transport-manager/reports/compliance-expiry"
    ),

  createRoute: (payload: CreateRoutePayload) =>
    post<CreateRoutePayload, { route: TransportManagerRouteRecord }>("/transport-manager/routes", payload),

  assignVehicleStaff: (
    routeId: number,
    payload: AssignVehicleStaffPayload
  ) =>
    post<
      AssignVehicleStaffPayload,
      { assigned: boolean }
    >(`/transport-manager/routes/${routeId}/assign-vehicle-staff`, payload),

  assignStudents: (routeId: number, payload: AssignStudentsPayload) =>
    post<AssignStudentsPayload, { assigned: boolean }>(
      `/transport-manager/routes/${routeId}/students`,
      payload
    ),

  createTrip: (routeId: number) =>
    post<{}, TripDetailRecord>(`/transport-manager/routes/${routeId}/trips`, {}),

  updateTripStatus: (tripId: number, payload: UpdateTripStatusPayload) =>
    patch<UpdateTripStatusPayload, TripDetailRecord>(
      `/transport-manager/trips/${tripId}/status`,
      payload
    ),

  updateTripAttendance: (
    tripId: number,
    studentId: number,
    payload: UpdateTripAttendancePayload
  ) =>
    patch<UpdateTripAttendancePayload, TripDetailRecord>(
      `/transport-manager/trips/${tripId}/students/${studentId}/attendance`,
      payload
    ),

  reviewParentRequest: (
    requestId: number,
    payload: ReviewParentTransportRequestPayload
  ) =>
    patch<ReviewParentTransportRequestPayload, ParentTransportRequestDetailRecord>(
      `/transport-manager/parent-requests/${requestId}/review`,
      payload
    ),

  // Transport Calendar API
  getTransportAvailability: (date: string) =>
    get<TransportAvailabilityRecord>(`/transport-manager/transport/availability/${date}`),
  getAcademicYears: () =>
    get<AcademicYearRecord[]>("/transport-manager/academic-years"),
  getAcademicTerms: (academicYearId?: number) =>
    get<AcademicTermRecord[]>(
      academicYearId 
        ? `/transport-manager/academic-terms?academicYearId=${academicYearId}` 
        : "/transport-manager/academic-terms"
    ),
  getCalendarEvents: () =>
    get<CalendarEventRecord[]>("/transport-manager/calendar-events"),
  createAcademicYear: (payload: CreateAcademicYearPayload) =>
    post<CreateAcademicYearPayload, AcademicYearRecord>("/transport-manager/academic-years", payload),
  updateAcademicYear: (id: number, payload: UpdateAcademicYearPayload) =>
    patch<UpdateAcademicYearPayload, AcademicYearRecord>(`/transport-manager/academic-years/${id}`, payload),
  deleteAcademicYear: (id: number) =>
    del<Record<string, never>>(`/transport-manager/academic-years/${id}`),
  createAcademicTerm: (payload: CreateAcademicTermPayload) =>
    post<CreateAcademicTermPayload, AcademicTermRecord>("/transport-manager/academic-terms", payload),
  updateAcademicTerm: (id: number, payload: UpdateAcademicTermPayload) =>
    patch<UpdateAcademicTermPayload, AcademicTermRecord>(`/transport-manager/academic-terms/${id}`, payload),
  deleteAcademicTerm: (id: number) =>
    del<Record<string, never>>(`/transport-manager/academic-terms/${id}`),
  createCalendarEvent: (payload: CreateCalendarEventPayload) =>
    post<CreateCalendarEventPayload, CalendarEventRecord>("/transport-manager/calendar-events", payload),
  updateCalendarEvent: (id: number, payload: UpdateCalendarEventPayload) =>
    patch<UpdateCalendarEventPayload, CalendarEventRecord>(`/transport-manager/calendar-events/${id}`, payload),
  deleteCalendarEvent: (id: number) =>
    del<Record<string, never>>(`/transport-manager/calendar-events/${id}`),

  // Compliance Documents
  getComplianceDocuments: () =>
    get<{ documents: DriverComplianceDocumentRecord[] }>("/compliance-documents/documents"),

  // Complaints
  getComplaints: () =>
    get<{ reports: DriverComplaintReportRecord[] }>("/complaints/reports"),
};
