import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../../../../../lib/api';
import { formatDateInAppTimeZone, getTodayInAppTimeZone } from '../../../../../../utils/dateTime';
import "./Assignments.css";

// ─── Types ────────────────────────────────────────────────────────────────────

type StudentOption = {
  id: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  grade: string;
  stream: string;
};

type RouteOption = {
  id: number;           // Database primary key (used internally)
  routeId: string;      // Display code (RT-001, etc.)
  routeName: string;
};

type StopOption = {
  id: number;           // Database primary key
  stopId: string;       // Display code (ST-001, etc.)
  stopName: string;
  routeId: number;      // Foreign key to routes.id (numeric)
  routeCode?: string;   // Optional: RT-001 for display
  routeName?: string;   // Optional: route name for display
};

type AssignmentRecord = {
  id: number;
  studentId: number;
  studentName: string;
  admissionNumber: string;
  grade: string;
  stream: string;
  routeId: number;      // Foreign key to routes.id (numeric)
  routeName: string;
  stopId: number;       // Foreign key to stops.id (numeric)
  stopName: string;
  tripType: 'Morning' | 'Evening' | 'Both';
  status: 'Active' | 'Inactive' | 'Temporary';
  effectiveFrom: string;
  effectiveTo: string | null;
};

// Raw types for API responses before normalization
interface RawStudentOption {
  id: number;
  admissionNumber?: string;
  admission_number?: string;
  firstName?: string;
  first_name?: string;
  lastName?: string;
  last_name?: string;
  grade?: string;
  stream?: string;
}

interface RawRouteOption {
  id: number;
  routeId?: string;
  route_id?: string;
  routeName?: string;
  route_name?: string;
}

interface RawStopOption {
  id: number;
  stopId?: string;
  stop_id?: string;
  stopName?: string;
  stop_name?: string;
  routeId?: number;
  route_id?: number;
  routeCode?: string;
  route_code?: string;
  routeName?: string;
  route_name?: string;
}

interface RawAssignmentRecord {
  id: number;
  studentId?: number;
  student_id?: number;
  firstName?: string;
  first_name?: string;
  lastName?: string;
  last_name?: string;
  studentName?: string;
  admissionNumber?: string;
  admission_number?: string;
  grade?: string;
  stream?: string;
  routeId?: number;
  route_id?: number;
  routeName?: string;
  route_name?: string;
  stopId?: number;
  stop_id?: number;
  stopName?: string;
  stop_name?: string;
  tripType: 'Morning' | 'Evening' | 'Both';
  status: 'Active' | 'Inactive' | 'Temporary';
  effectiveFrom: string;
  effectiveTo: string | null;
}

// ─── API Setup ────────────────────────────────────────────────────────────────

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('soho_auth_token');
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

// ─── Helper Functions ─────────────────────────────────────────────────────────

const extractArray = <T,>(payload: unknown, key?: string): T[] => {
  if (Array.isArray(payload)) return payload as T[];

  const response = payload as { data?: unknown; [key: string]: unknown } | undefined;
  if (Array.isArray(response?.data)) return response.data as T[];
  if (key && response?.data && typeof response.data === 'object') {
    const nested = response.data as Record<string, unknown>;
    if (Array.isArray(nested[key])) return nested[key] as T[];
  }
  
  const raw = payload as Record<string, unknown>;
  if (key && raw && typeof raw === 'object' && Array.isArray(raw[key])) {
    return raw[key] as T[];
  }

  return [];
};

const createEmptyForm = () => ({
  studentId: '',
  routeId: '',
  stopId: '',
  tripType: 'Both' as 'Morning' | 'Evening' | 'Both',
  status: 'Active' as 'Active' | 'Inactive' | 'Temporary',
  effectiveFrom: getTodayInAppTimeZone(),
  effectiveTo: '',
});

const ASSIGNMENTS_PAGE_SIZE = 10;

// ─── Main Component ───────────────────────────────────────────────────────────

const Assignments = () => {
  const [assignments, setAssignments] = useState<AssignmentRecord[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [stops, setStops] = useState<StopOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');
  const [isDuplicateAssignmentError, setIsDuplicateAssignmentError] = useState(false);
  const [editingAssignmentId, setEditingAssignmentId] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState(createEmptyForm);
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [assignmentStatusFilter, setAssignmentStatusFilter] =
    useState<AssignmentRecord['status'] | 'All'>('All');
  const [assignmentRouteFilter, setAssignmentRouteFilter] = useState('All');
  const [assignmentPage, setAssignmentPage] = useState(1);
  const editingAssignment = assignments.find((assignment) => assignment.id === editingAssignmentId);
  const availableStudents = students.filter((student) =>
    !assignments.some((assignment) => assignment.studentId === student.id)
    || editingAssignment?.studentId === student.id
  );
  const filteredAssignments = useMemo(() => {
    const query = assignmentSearch.trim().toLowerCase();
    return assignments.filter((assignment) => {
      const matchesSearch = !query || [
        assignment.studentName,
        assignment.admissionNumber,
        assignment.grade,
        assignment.stream,
        assignment.routeName,
        assignment.stopName,
      ].some((value) => value.toLowerCase().includes(query));
      const matchesStatus =
        assignmentStatusFilter === 'All' || assignment.status === assignmentStatusFilter;
      const matchesRoute =
        assignmentRouteFilter === 'All' || String(assignment.routeId) === assignmentRouteFilter;
      return matchesSearch && matchesStatus && matchesRoute;
    });
  }, [assignments, assignmentSearch, assignmentStatusFilter, assignmentRouteFilter]);
  const assignmentPageCount = Math.max(
    1,
    Math.ceil(filteredAssignments.length / ASSIGNMENTS_PAGE_SIZE)
  );
  const visibleAssignmentPage = Math.min(assignmentPage, assignmentPageCount);
  const assignmentStartIndex = (visibleAssignmentPage - 1) * ASSIGNMENTS_PAGE_SIZE;
  const paginatedAssignments = filteredAssignments.slice(
    assignmentStartIndex,
    assignmentStartIndex + ASSIGNMENTS_PAGE_SIZE
  );
  const assignmentEndIndex = Math.min(
    assignmentStartIndex + ASSIGNMENTS_PAGE_SIZE,
    filteredAssignments.length
  );

  // ─── Data Loading ───────────────────────────────────────────────────────────

  const loadData = async () => {
    setLoading(true);
    try {
      const [assignmentsRes, studentsRes, routesRes, stopsRes] = await Promise.all([
        axiosInstance.get('/student-assignments'),
        axiosInstance.get('/students'),
        axiosInstance.get('/routes'),
        axiosInstance.get('/stops'),
      ]);

      // Normalize students
      const rawStudents = extractArray<RawStudentOption>(studentsRes.data, 'students');
      const nextStudents: StudentOption[] = rawStudents.map((s) => ({
        id: s.id,
        admissionNumber: String(s.admissionNumber || s.admission_number || ''),
        firstName: String(s.firstName || s.first_name || ''),
        lastName: String(s.lastName || s.last_name || ''),
        grade: String(s.grade || ''),
        stream: String(s.stream || ''),
      }));

      // Normalize routes - store numeric id for internal use, routeId for display
      const rawRoutes = extractArray<RawRouteOption>(routesRes.data, 'routes');
      const nextRoutes: RouteOption[] = rawRoutes.map((r) => ({
        id: r.id,
        routeId: String(r.routeId || r.route_id || ''),
        routeName: String(r.routeName || r.route_name || ''),
      }));

      // Normalize stops - resolve string route code to numeric route.id
      const rawStops = extractArray<RawStopOption>(stopsRes.data, 'stops');
      const nextStops: StopOption[] = rawStops.map((s) => {
        // The stops API returns routeId as the string route code (e.g. "RT-001")
        // We need the numeric route PK for matching against the route dropdown
        const stopRouteCode = String(s.routeId || s.route_id || s.routeCode || s.route_code || '');
        const matchedRoute = nextRoutes.find((r) => r.routeId === stopRouteCode);
        return {
          id: s.id,
          stopId: String(s.stopId || s.stop_id || ''),
          stopName: String(s.stopName || s.stop_name || ''),
          routeId: matchedRoute?.id ?? Number(s.route_id ?? 0),
          routeCode: stopRouteCode,
          routeName: String(s.routeName || s.route_name || matchedRoute?.routeName || ''),
        };
      });

      // Normalize assignments
      const rawAssignments = extractArray<RawAssignmentRecord>(assignmentsRes.data, 'assignments');
      const nextAssignments: AssignmentRecord[] = rawAssignments.map((a) => ({
        id: a.id,
        studentId: Number(a.student_id ?? a.studentId),
        studentName: a.studentName || `${a.firstName || a.first_name || ''} ${a.lastName || a.last_name || ''}`.trim(),
        admissionNumber: String(a.admissionNumber || a.admission_number || ''),
        grade: String(a.grade || ''),
        stream: String(a.stream || ''),
        routeId: Number(a.route_id ?? a.routeId),
        routeName: String(a.routeName || a.route_name || ''),
        stopId: Number(a.stop_id ?? a.stopId),
        stopName: String(a.stopName || a.stop_name || ''),
        tripType: a.tripType,
        status: a.status,
        effectiveFrom: String(a.effectiveFrom),
        effectiveTo: a.effectiveTo ?? null,
      }));

      setAssignments(nextAssignments);
      setStudents(nextStudents);
      setRoutes(nextRoutes);
      setStops(nextStops);

      if (nextRoutes.length === 0) {
        setMessageType('error');
        setMessage('No routes found. Please create routes first.');
      }
    } catch (error) {
      console.error(error);
      setMessageType('error');
      setMessage('Unable to load assignments right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  // ─── Handlers ───────────────────────────────────────────────────────────────

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        studentId: Number(form.studentId),
        routeId: Number(form.routeId),
        stopId: Number(form.stopId),
        tripType: form.tripType,
        status: form.status,
        effectiveFrom: form.effectiveFrom,
        effectiveTo: form.effectiveTo || null,
      };
      if (editingAssignmentId === null) {
        await axiosInstance.post('/student-assignments', payload);
      } else {
        await axiosInstance.patch(`/student-assignments/${editingAssignmentId}`, payload);
      }
      setMessageType('success');
      setMessage(editingAssignmentId === null ? 'Assignment created successfully.' : 'Assignment updated successfully.');
      setIsDuplicateAssignmentError(false);
      setEditingAssignmentId(null);
      setIsFormOpen(false);
      setForm(createEmptyForm());
      await loadData();
    } catch (error: unknown) {
      console.error(error);
      setMessageType('error');
      let errorMessage = 'Failed to create the assignment.';
      let duplicateError = false;

      if (axios.isAxiosError(error) && error.response?.data?.message) {
        errorMessage = String(error.response.data.message);
      } else if (error instanceof Error) {
        errorMessage = error.message;
      }

      duplicateError = errorMessage.toLowerCase().includes('already has an assignment');

      setIsDuplicateAssignmentError(duplicateError);
      setMessage(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (assignment: AssignmentRecord) => {
    setEditingAssignmentId(assignment.id);
    setIsFormOpen(true);
    setIsDuplicateAssignmentError(false);
    setMessage('');
    setForm({
      studentId: String(assignment.studentId),
      routeId: String(assignment.routeId),
      stopId: String(assignment.stopId),
      tripType: assignment.tripType,
      status: assignment.status,
      effectiveFrom: assignment.effectiveFrom.slice(0, 10),
      effectiveTo: assignment.effectiveTo?.slice(0, 10) ?? '',
    });
  };

  const handleCancelForm = () => {
    setIsFormOpen(false);
    setEditingAssignmentId(null);
    setIsDuplicateAssignmentError(false);
    setForm(createEmptyForm());
  };

  const handleOpenForm = () => {
    setMessage('');
    setEditingAssignmentId(null);
    setIsDuplicateAssignmentError(false);
    setForm(createEmptyForm());
    setIsFormOpen(true);
  };

  const handleDelete = async (assignmentId: number) => {
    if (!confirm('Are you sure you want to remove this assignment?')) return;
    
    try {
      await axiosInstance.delete(`/student-assignments/${assignmentId}`);
      if (editingAssignmentId === assignmentId) {
        handleCancelForm();
      }
      setMessageType('success');
      setMessage('Assignment removed successfully.');
      await loadData();
    } catch (error) {
      console.error(error);
      setMessageType('error');
      setMessage('Failed to remove the assignment.');
    }
  };

  // Get stops filtered by selected route (using numeric routeId comparison)
  const getFilteredStops = () => {
    if (!form.routeId) return [];
    return stops.filter((stop) => stop.routeId === Number(form.routeId));
  };

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="assignments-container">
      <div className="assignments-header">
        <div>
          <h2 className="assignments-title">Student Assignments</h2>
          <p className="assignments-description">Create and manage student-to-route assignments.</p>
        </div>
        <button
          type="button"
          className="assignments-toggle-form-btn"
          onClick={isFormOpen ? handleCancelForm : handleOpenForm}
          aria-expanded={isFormOpen}
          aria-controls="student-assignment-form"
        >
          {isFormOpen ? 'Close Form' : 'New Assignment'}
        </button>
      </div>

      {message && (
        <div className={`assignments-message assignments-message--${messageType}`}>
          {message}
        </div>
      )}

      {isFormOpen && (
      <form id="student-assignment-form" onSubmit={handleSubmit} className="assignments-form">
        <div className="assignments-form-grid">
          {/* Student Dropdown */}
          <div className="assignments-form-field">
            <label className="assignments-form-label">
              Student
              <select 
                className="assignments-form-select"
                value={form.studentId} 
                onChange={(event) => {
                  setIsDuplicateAssignmentError(false);
                  setForm((prev) => ({ ...prev, studentId: event.target.value }));
                }}
                required
              >
                <option value="">Select student</option>
                {availableStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.admissionNumber} · {student.firstName} {student.lastName} ({student.grade} {student.stream})
                  </option>
                ))}
              </select>
            </label>
            {isDuplicateAssignmentError && (
              <span className="assignments-form-hint assignments-form-hint--rule">
                This student already has an assignment. Edit or remove their current assignment first.
              </span>
            )}
            {availableStudents.length === 0 && !loading && (
              <span className="assignments-form-hint">
                All students already have route assignments.
              </span>
            )}
          </div>

          {/* Route Dropdown - uses numeric id as value */}
          <div className="assignments-form-field">
            <label className="assignments-form-label">
              Route
              <select 
                className="assignments-form-select"
                value={form.routeId} 
                onChange={(event) => {
                  setForm((prev) => ({ ...prev, routeId: event.target.value, stopId: '' }));
                }} 
                required
              >
                <option value="">Select route</option>
                {routes.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.routeId} · {route.routeName}
                  </option>
                ))}
              </select>
            </label>
            {routes.length === 0 && !loading && (
              <span className="assignments-form-hint">No routes found. Please create routes first.</span>
            )}
          </div>

          {/* Stop Dropdown - filters by numeric routeId */}
          <div className="assignments-form-field">
            <label className="assignments-form-label">
              Stop
              <select 
                className="assignments-form-select"
                value={form.stopId} 
                onChange={(event) => setForm((prev) => ({ ...prev, stopId: event.target.value }))} 
                required
                disabled={!form.routeId}
              >
                <option value="">Select stop</option>
                {getFilteredStops().map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    {stop.stopId} · {stop.stopName}
                  </option>
                ))}
              </select>
            </label>
            {!form.routeId && (
              <span className="assignments-form-hint">Please select a route first</span>
            )}
            {form.routeId && getFilteredStops().length === 0 && (
              <span className="assignments-form-hint">No stops found for this route. Please add stops first.</span>
            )}
          </div>

          {/* Trip Type Dropdown */}
          <div className="assignments-form-field">
            <label className="assignments-form-label">
              Trip Type
              <select 
                className="assignments-form-select"
                value={form.tripType} 
                onChange={(event) => setForm((prev) => ({ ...prev, tripType: event.target.value as 'Morning' | 'Evening' | 'Both' }))}
              >
                <option value="Both">Both (Morning & Evening)</option>
                <option value="Morning">Morning Only</option>
                <option value="Evening">Evening Only</option>
              </select>
            </label>
          </div>

          {/* Status Dropdown */}
          <div className="assignments-form-field">
            <label className="assignments-form-label">
              Status
              <select 
                className="assignments-form-select"
                value={form.status} 
                onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value as 'Active' | 'Inactive' | 'Temporary' }))}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Temporary">Temporary</option>
              </select>
            </label>
          </div>

          {/* Effective From Date */}
          <div className="assignments-form-field">
            <label className="assignments-form-label">
              Effective From
              <input 
                type="date" 
                className="assignments-form-input"
                value={form.effectiveFrom} 
                onChange={(event) => setForm((prev) => ({ ...prev, effectiveFrom: event.target.value }))} 
                required 
              />
            </label>
          </div>

          {/* Effective To Date (Optional) */}
          <div className="assignments-form-field">
            <label className="assignments-form-label">
              Effective To (Optional)
              <input 
                type="date" 
                className="assignments-form-input"
                value={form.effectiveTo} 
                onChange={(event) => setForm((prev) => ({ ...prev, effectiveTo: event.target.value }))} 
              />
            </label>
          </div>
        </div>

        <div className="assignments-form-actions">
          <button
            type="submit"
            className="assignments-submit-btn"
            disabled={submitting || loading || !form.studentId}
          >
            {submitting
              ? (editingAssignmentId === null ? 'Creating Assignment...' : 'Updating Assignment...')
              : (editingAssignmentId === null ? 'Create Assignment' : 'Save Changes')}
          </button>
          {editingAssignmentId !== null && (
            <button
              type="button"
              className="assignments-cancel-btn"
              onClick={handleCancelForm}
              disabled={submitting}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
      )}

      <div className="assignments-filter-bar">
        <input
          type="search"
          className="assignments-filter-input"
          placeholder="Search student, route, or stop..."
          value={assignmentSearch}
          onChange={(event) => {
            setAssignmentSearch(event.target.value);
            setAssignmentPage(1);
          }}
          aria-label="Search student assignments"
        />
        <select
          className="assignments-filter-select"
          value={assignmentStatusFilter}
          onChange={(event) => {
            setAssignmentStatusFilter(
              event.target.value as AssignmentRecord['status'] | 'All'
            );
            setAssignmentPage(1);
          }}
          aria-label="Filter assignments by status"
        >
          <option value="All">All statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Temporary">Temporary</option>
        </select>
        <select
          className="assignments-filter-select"
          value={assignmentRouteFilter}
          onChange={(event) => {
            setAssignmentRouteFilter(event.target.value);
            setAssignmentPage(1);
          }}
          aria-label="Filter assignments by route"
        >
          <option value="All">All routes</option>
          {routes.map((route) => (
            <option key={route.id} value={route.id}>
              {route.routeId} · {route.routeName}
            </option>
          ))}
        </select>
      </div>

      {/* Assignments Table */}
      <div className="assignments-table-container">
        {loading && assignments.length === 0 ? (
          <div className="assignments-loading">Loading assignments...</div>
        ) : (
          <table className="assignments-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Route / Stop</th>
                <th>Trip Type</th>
                <th>Status</th>
                <th>Effective Period</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAssignments.map((assignment) => (
                <tr key={assignment.id}>
                  <td className="assignments-table-cell">
                    <div className="assignments-student-info">
                      <span className="assignments-student-name">{assignment.studentName}</span>
                      <span className="assignments-table-sub">
                        {assignment.admissionNumber} · {assignment.grade} {assignment.stream}
                      </span>
                    </div>
                  </td>
                  <td className="assignments-table-cell">
                    <div className="assignments-route-info">
                      <span className="assignments-route-name">{assignment.routeName}</span>
                      <span className="assignments-table-sub">{assignment.stopName}</span>
                    </div>
                  </td>
                  <td className="assignments-table-cell">
                    <span className={`assignments-trip-badge assignments-trip-badge--${assignment.tripType.toLowerCase()}`}>
                      {assignment.tripType}
                    </span>
                  </td>
                  <td className="assignments-table-cell">
                    <span className={`assignments-status-badge assignments-status-badge--${assignment.status.toLowerCase()}`}>
                      {assignment.status}
                    </span>
                  </td>
                  <td className="assignments-table-cell">
                    <div className="assignments-effective-dates">
                      <span>From: {formatDateInAppTimeZone(assignment.effectiveFrom)}</span>
                      {assignment.effectiveTo && (
                        <span>To: {formatDateInAppTimeZone(assignment.effectiveTo)}</span>
                      )}
                    </div>
                  </td>
                  <td className="assignments-table-cell">
                    <div className="assignments-actions">
                      <button
                        type="button"
                        className="assignments-edit-btn"
                        onClick={() => handleEdit(assignment)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="assignments-delete-btn"
                        onClick={() => void handleDelete(assignment.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && filteredAssignments.length === 0 && (
          <div className="assignments-empty">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <p>{assignments.length === 0 ? 'No assignments yet' : 'No matching assignments'}</p>
            <p className="assignments-empty-sub">
              {assignments.length === 0
                ? 'Select New Assignment to create your first assignment.'
                : 'Try adjusting your search or filters.'}
            </p>
          </div>
        )}
        {filteredAssignments.length > 0 && (
          <div className="assignments-table-footer">
            <span>
              Showing {assignmentStartIndex + 1}–{assignmentEndIndex} of {filteredAssignments.length} assignments
            </span>
            {assignmentPageCount > 1 && (
              <div className="assignments-pagination">
                <button
                  type="button"
                  className="assignments-page-btn"
                  onClick={() => setAssignmentPage(visibleAssignmentPage - 1)}
                  disabled={visibleAssignmentPage === 1}
                >
                  Previous
                </button>
                <span>Page {visibleAssignmentPage} of {assignmentPageCount}</span>
                <button
                  type="button"
                  className="assignments-page-btn"
                  onClick={() => setAssignmentPage(visibleAssignmentPage + 1)}
                  disabled={visibleAssignmentPage === assignmentPageCount}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Assignments;
