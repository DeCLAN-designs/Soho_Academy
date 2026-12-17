
import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactDOM from 'react-dom';
import axios from 'axios';
import { API_BASE_URL } from '../../../../../../lib/api';
import { formatDateInAppTimeZone, formatTimeInAppTimeZone, getTodayInAppTimeZone } from '../../../../../../utils/dateTime';
import { getTripWaveForGrade, getTripWaveGradeLabel, getTripWavePickupLabel, type TripSession } from '../../../../../../utils/tripWaves';
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination';
import './StudentAttendance.css';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AttendanceRecord {
  id: number;
  student_id: number;
  student_name: string;
  admission_number: string;
  grade: string;
  stream: string;
  stop_name: string;
  stop_id: number;
  trip_id: number;
  trip_wave?: 1 | 2 | 3;
  route_name?: string;
  departure_time?: string;
  trip_type: 'Morning' | 'Evening';
  boarding_status: 'Boarded' | 'Absent' | 'Missed Pickup' | 'Parent Pickup';
  dropoff_status: 'Dropped Off' | 'Not Dropped' | 'Parent Pickup' | 'Pending';
  boarded_at: string | null;
  dropped_off_at: string | null;
  confirmed_by: string | null;
  notes: string | null;
  attendance_date: string;
}

interface TripOption {
  id: number;
  trip_id: string;
  route_id: string;
  route_name: string;
  vehicle_plate: string;
  driver_name: string;
  assistant_name: string;
  departure_time: string;
  status: 'In Progress' | 'On Time' | 'Delayed' | 'Completed' | 'Not Started' | 'Overdue';
  trip_type: 'Morning' | 'Evening';
  trip_wave: 1 | 2 | 3;
  stops_completed: number;
  total_stops: number;
}

interface RouteOption {
  id: number;
  route_id: string;
  route_name: string;
}

interface AttendanceSummary {
  total: number;
  boarded: number;
  absent: number;
  missed_pickup: number;
  parent_pickup: number;
  dropped_off: number;
  pending_dropoff: number;
}

interface UpdatePayload {
  boarding_status?: AttendanceRecord['boarding_status'];
  dropoff_status?: AttendanceRecord['dropoff_status'];
  notes?: string;
}

interface RoleSection {
  heading: string;
  description: string;
  cards?: string[];
}

interface Props {
  section: RoleSection;
}

type ApiError = { response?: { status?: number; data?: { message?: string } } };
const isApiError = (err: unknown): err is ApiError =>
  typeof err === 'object' && err !== null;

// ─── API Setup ────────────────────────────────────────────────────────────────

const axiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

axiosInstance.interceptors.request.use((config) => {
  const token = localStorage.getItem('soho_auth_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

axiosInstance.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      ['soho_auth_token', 'soho_user_role', 'soho_user_number_plate',
        'soho_user_first_name', 'soho_user_last_name',
        'soho_user_profile_photo_url'].forEach(k => localStorage.removeItem(k));
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

const normalizeListResponse = <T,>(payload: unknown, key?: string): T[] => {
  if (Array.isArray(payload)) return payload as T[];
  const response = payload as { data?: unknown; [key: string]: unknown } | undefined;
  if (Array.isArray(response?.data)) return response.data as T[];
  if (key && response?.data && typeof response.data === 'object' && Array.isArray((response.data as Record<string, unknown>)[key])) {
    return ((response.data as Record<string, unknown>)[key] as T[]);
  }
  return [];
};

const apiService = {
  getRoutes: async (): Promise<RouteOption[]> => {
    const res = await axiosInstance.get('/routes');
    const raw = normalizeListResponse<Record<string, unknown>>(res.data, 'routes');
    return raw.map(r => ({
      id: Number(r.id),
      route_id: String(r.routeId ?? r.route_id ?? ''),
      route_name: String(r.routeName ?? r.route_name ?? ''),
    }));
  },
  getTrips: async (date: string, tripType: 'Morning' | 'Evening', routeId?: string): Promise<TripOption[]> => {
    const params: Record<string, string> = { date, trip_type: tripType };
    if (routeId && routeId !== 'All') params.route_id = routeId;
    const res = await axiosInstance.get('/trips', { params });
    return normalizeListResponse<TripOption>(res.data, 'trips');
  },
  getAttendance: async (tripId: number): Promise<AttendanceRecord[]> => {
    const res = await axiosInstance.get(`/attendance/trip/${tripId}`);
    return normalizeListResponse<AttendanceRecord>(res.data, 'attendance');
  },
  updateAttendance: async (id: number, payload: UpdatePayload): Promise<AttendanceRecord> => {
    const res = await axiosInstance.patch(`/attendance/${id}`, payload);
    const data = (res.data?.data ?? res.data) as AttendanceRecord | AttendanceRecord[] | undefined;
    return Array.isArray(data) ? data.find(item => item.id === id) ?? data[0] : data as AttendanceRecord;
  },
};

// ─── Mock Data ────────────────────────────────────────────────────────────────

const MOCK_ROUTES: RouteOption[] = [
  { id: 1, route_id: 'RT-001', route_name: 'Westlands Route' },
  { id: 2, route_id: 'RT-002', route_name: 'Karen Route' },
  { id: 3, route_id: 'RT-003', route_name: 'Lavington Route' },
  { id: 4, route_id: 'RT-004', route_name: 'Langata Route' },
  { id: 5, route_id: 'RT-005', route_name: 'Kilimani Route' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeSummary(records: AttendanceRecord[]): AttendanceSummary {
  return {
    total: records.length,
    boarded: records.filter(r => r.boarding_status === 'Boarded').length,
    absent: records.filter(r => r.boarding_status === 'Absent').length,
    missed_pickup: records.filter(r => r.boarding_status === 'Missed Pickup').length,
    parent_pickup: records.filter(r => r.boarding_status === 'Parent Pickup').length,
    dropped_off: records.filter(r => r.dropoff_status === 'Dropped Off').length,
    pending_dropoff: records.filter(r => r.dropoff_status === 'Pending').length,
  };
}

function formatTime(dt: string | null): string {
  if (!dt) return '—';
  return formatTimeInAppTimeZone(dt);
}

function formatDate(d: string): string {
  return formatDateInAppTimeZone(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const BoardingBadge: React.FC<{ status: AttendanceRecord['boarding_status'] }> = ({ status }) => {
  const map: Record<string, string> = {
    'Boarded': 'sa-badge sa-badge--boarded',
    'Absent': 'sa-badge sa-badge--absent',
    'Missed Pickup': 'sa-badge sa-badge--missed',
    'Parent Pickup': 'sa-badge sa-badge--parent',
  };
  return <span className={map[status] || 'sa-badge'}>{status}</span>;
};

const DropoffBadge: React.FC<{ status: AttendanceRecord['dropoff_status'] }> = ({ status }) => {
  const map: Record<string, string> = {
    'Dropped Off': 'sa-badge sa-badge--boarded',
    'Not Dropped': 'sa-badge sa-badge--absent',
    'Parent Pickup': 'sa-badge sa-badge--parent',
    'Pending': 'sa-badge sa-badge--pending',
  };
  return <span className={map[status] || 'sa-badge'}>{status}</span>;
};

const TripStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, string> = {
    'In Progress': 'sa-trip-badge sa-trip-badge--ontime',
    'On Time': 'sa-trip-badge sa-trip-badge--ontime',
    'Delayed': 'sa-trip-badge sa-trip-badge--delayed',
    'Completed': 'sa-trip-badge sa-trip-badge--completed',
    'Not Started': 'sa-trip-badge sa-trip-badge--notstarted',
    'Overdue': 'sa-trip-badge sa-trip-badge--overdue',
  };
  return <span className={map[status] || 'sa-trip-badge'}>{status === 'On Time' ? 'In Progress' : status}</span>;
};

const EmptyState: React.FC<{ message: string; sub?: string }> = ({ message, sub }) => (
  <div className="sa-empty">
    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
    <p className="sa-empty__title">{message}</p>
    {sub && <p className="sa-empty__sub">{sub}</p>}
  </div>
);

// ─── Update Modal ─────────────────────────────────────────────────────────────

interface UpdateModalProps {
  record: AttendanceRecord;
  onClose: () => void;
  onSave: (id: number, payload: UpdatePayload) => Promise<void>;
}

const UpdateModal: React.FC<UpdateModalProps> = ({ record, onClose, onSave }) => {
  const [boarding, setBoarding] = useState<AttendanceRecord['boarding_status']>(record.boarding_status);
  const [dropoff, setDropoff] = useState<AttendanceRecord['dropoff_status']>(record.dropoff_status);
  const [notes, setNotes] = useState(record.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(record.id, { boarding_status: boarding, dropoff_status: dropoff, notes: notes.trim() || undefined });
      onClose();
    } catch (err) {
      setError('Failed to update attendance. Please try again.');
      console.error('Update error:', err);
    } finally {
      setSaving(false);
    }
  };

  return ReactDOM.createPortal(
    <div className="sa-modal-overlay" onClick={onClose}>
      <div className="sa-modal" onClick={e => e.stopPropagation()}>
        <div className="sa-modal__header">
          <div>
            <h3 className="sa-modal__title">Update Student Attendance</h3>
            <p className="sa-modal__sub">{record.student_name} · {record.admission_number}</p>
          </div>
          <button className="sa-modal__close" onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="sa-modal__body">
          <div className="sa-modal__info-row">
            <span><strong>Stop:</strong> {record.stop_name}</span>
            <span><strong>Grade:</strong> {record.grade} {record.stream}</span>
            <span><strong>Trip:</strong> {record.trip_type}</span>
          </div>
          {error && <div className="sa-modal__error">{error}</div>}

          <div className="sa-modal__field">
            <label className="sa-modal__label">Boarding Status</label>
            <select className="sa-modal__select" value={boarding} onChange={e => setBoarding(e.target.value as AttendanceRecord['boarding_status'])}>
              <option value="Boarded">Boarded</option>
              <option value="Absent">Absent</option>
              <option value="Missed Pickup">Missed Pickup</option>
              <option value="Parent Pickup">Parent Pickup</option>
            </select>
          </div>

          <div className="sa-modal__field">
            <label className="sa-modal__label">Drop-off Status</label>
            <select className="sa-modal__select" value={dropoff} onChange={e => setDropoff(e.target.value as AttendanceRecord['dropoff_status'])}>
              <option value="Pending">Pending</option>
              <option value="Dropped Off">Dropped Off</option>
              <option value="Not Dropped">Not Dropped</option>
              <option value="Parent Pickup">Parent Pickup</option>
            </select>
          </div>

          <div className="sa-modal__field">
            <label className="sa-modal__label">Notes <span className="sa-modal__optional">(optional)</span></label>
            <textarea
              className="sa-modal__textarea"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add any relevant notes..."
              rows={3}
            />
          </div>
        </div>

        <div className="sa-modal__footer">
          <button className="sa-btn sa-btn--ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="sa-btn sa-btn--primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ─── Attendance Table ─────────────────────────────────────────────────────────

interface TableProps {
  records: AttendanceRecord[];
  onEdit: (r: AttendanceRecord) => void;
  showRoute?: boolean;
  session?: TripSession;
  showWaveMismatch?: boolean;
}

const AttendanceTable: React.FC<TableProps> = ({ records, onEdit, showRoute = false, session, showWaveMismatch = false }) => (
  <div className="sa-table-wrap">
    <table className="sa-table">
      <thead>
        <tr>
          <th>Student</th>
          <th>Grade</th>
          {showRoute && <th>Route</th>}
          <th>Boarding</th>
          <th>Boarded At</th>
          <th>Drop-off</th>
          <th>Dropped At</th>
          <th>Confirmed By</th>
          <th>Notes</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {records.map(r => (
          <tr key={r.id} className={r.boarding_status === 'Absent' || r.boarding_status === 'Missed Pickup' ? 'sa-table__row--alert' : ''}>
            <td>
              <div className="sa-student-cell">
                <div className="sa-student-cell__avatar">{r.student_name.charAt(0)}</div>
                <div>
                  <div className="sa-student-cell__name">{r.student_name}</div>
                  <div className="sa-student-cell__adm">{r.admission_number}</div>
                </div>
              </div>
            </td>
            <td>
              <span className="sa-grade-tag">{r.grade} {r.stream}</span>
              {showWaveMismatch && session && getTripWaveForGrade(r.grade, session) !== Number(r.trip_wave || 1) && (
                <span className="sa-wave-mismatch">Wave mismatch</span>
              )}
            </td>
            {showRoute && <td>{r.route_name || '—'}</td>}
            <td><BoardingBadge status={r.boarding_status} /></td>
            <td className="sa-time-cell">{formatTime(r.boarded_at)}</td>
            <td><DropoffBadge status={r.dropoff_status} /></td>
            <td className="sa-time-cell">{formatTime(r.dropped_off_at)}</td>
            <td className="sa-confirmed-cell">{r.confirmed_by || '—'}</td>
            <td className="sa-notes-cell" title={r.notes || ''}>{r.notes ? r.notes.slice(0, 30) + (r.notes.length > 30 ? '...' : '') : '—'}</td>
            <td>
              <button className="sa-btn-icon" onClick={() => onEdit(r)} title="Update attendance">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// ─── Missed / Absent Log ──────────────────────────────────────────────────────

const MissedLog: React.FC<{ records: AttendanceRecord[] }> = ({ records }) => {
  if (records.length === 0) {
    return <EmptyState message="No missed or absent students" sub="All students have been accounted for on this trip." />;
  }
  return (
    <div className="sa-log">
      <div className="sa-log__header">
        <span className="sa-log__count">{records.length} student{records.length !== 1 ? 's' : ''} require attention</span>
      </div>
      {records.map(r => (
        <div key={r.id} className={`sa-log-card sa-log-card--${r.boarding_status === 'Absent' ? 'absent' : 'missed'}`}>
          <div className="sa-log-card__left">
            <div className="sa-student-cell__avatar sa-student-cell__avatar--lg">{r.student_name.charAt(0)}</div>
            <div>
              <div className="sa-log-card__name">{r.student_name}</div>
              <div className="sa-log-card__meta">{r.admission_number} · {r.grade} {r.stream}</div>
              <div className="sa-log-card__stop">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
                </svg>
                {r.stop_name}
              </div>
            </div>
          </div>
          <div className="sa-log-card__right">
            <BoardingBadge status={r.boarding_status} />
            {r.notes && <p className="sa-log-card__notes">{r.notes}</p>}
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

const StudentAttendance: React.FC<Props> = ({ section }) => {
  const [isFirstPaint, setIsFirstPaint] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(getTodayInAppTimeZone());
  const [selectedTripType, setSelectedTripType] = useState<'Morning' | 'Evening'>('Morning');

  // ── NEW: Route filter state ───────────────────────────────────────────────
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [filterRoute, setFilterRoute] = useState<string>('All');
  const [routesLoading, setRoutesLoading] = useState(false);

  const [trips, setTrips] = useState<TripOption[]>([]);
  const [selectedTrip, setSelectedTrip] = useState<TripOption | null>(null);
  const [showAllWaves, setShowAllWaves] = useState(true);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [tripsLoading, setTripsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBoarding, setFilterBoarding] = useState<string>('All');
  const [filterStop, setFilterStop] = useState<string>('All');

  // ── NEW: Grade filter state ───────────────────────────────────────────────
  const [filterGrade, setFilterGrade] = useState<string>('All');
  const [filterWave, setFilterWave] = useState<string>('All');

  const [groupByStop, setGroupByStop] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [logPage, setLogPage] = useState(1);
  const isMounted = useRef(true);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [activeTab, setActiveTab] = useState<'attendance' | 'log'>('attendance');

  useEffect(() => {
    setCurrentPage(1);
    setLogPage(1);
  }, [
    selectedTrip,
    selectedDate,
    selectedTripType,
    filterRoute,
    filterBoarding,
    filterStop,
    filterGrade,
    filterWave,
    searchQuery,
  ]);

  // LCP Optimization: Defer data fetching until after first paint
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setIsFirstPaint(false);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── NEW: Fetch routes once on mount ──────────────────────────────────────
  useEffect(() => {
    if (isFirstPaint) return;
    setRoutesLoading(true);
    apiService.getRoutes()
      .then(data => {
        if (isMounted.current) setRoutes(data.length > 0 ? data : MOCK_ROUTES);
      })
      .catch(() => {
        if (isMounted.current) setRoutes(MOCK_ROUTES);
      })
      .finally(() => {
        if (isMounted.current) setRoutesLoading(false);
      });
  }, [isFirstPaint]);

  // ── Fetch trips — now includes route filter ───────────────────────────────
  const fetchTrips = useCallback(async (date: string, tripType: 'Morning' | 'Evening', routeId: string) => {
    if (!isMounted.current) return;
    setTripsLoading(true);
    setApiError(null);
    try {
      const data = await apiService.getTrips(date, tripType, routeId !== 'All' ? routeId : undefined);
      if (!isMounted.current) return;
      setTrips(data);
      setShowAllWaves(true);
      setSelectedTrip(current => {
        if (data.length > 0 && (!current || current.trip_type !== tripType)) return data[0];
        if (data.length === 0) return null;
        return current;
      });
      if (data.length === 0) setAttendance([]);
    } catch (err) {
      if (!isMounted.current) return;
      setApiError(isApiError(err)
        ? err.response?.data?.message || 'Failed to load trips'
        : 'Network error. Please check your connection.');
      setTrips([]);
      setShowAllWaves(true);
      setSelectedTrip(null);
    } finally {
      if (isMounted.current) setTripsLoading(false);
    }
  }, []);

  // ── Fetch attendance for selected trip ───────────────────────────────────
  const fetchAttendance = useCallback(async (tripId: number) => {
    if (!isMounted.current) return;
    setLoading(true);
    setApiError(null);
    try {
      const data = await apiService.getAttendance(tripId);
      if (!isMounted.current) return;
      const trip = trips.find(item => item.id === tripId);
      setAttendance(data.map(record => ({
        ...record,
        trip_wave: trip?.trip_wave,
        route_name: trip?.route_name,
        departure_time: trip?.departure_time,
      })));
      // Reset grade filter when trip changes (new data may have different grades)
      setFilterGrade('All');
    } catch (err) {
      if (isMounted.current) {
        setApiError(isApiError(err)
          ? err.response?.data?.message || 'Failed to load attendance'
          : 'Failed to load attendance records');
      }
      console.error('Fetch attendance error:', err);
      setAttendance([]);
    } finally {
      if (isMounted.current) setLoading(false);
    }
  }, [trips]);

  const fetchAllWaveAttendance = useCallback(async () => {
    if (trips.length === 0) {
      setAttendance([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setApiError(null);
    try {
      const recordsByTrip = await Promise.all(trips.map(async trip => {
        const records = await apiService.getAttendance(trip.id);
        return records.map(record => ({
          ...record,
          trip_wave: trip.trip_wave,
          route_name: trip.route_name,
          departure_time: trip.departure_time,
        }));
      }));
      if (!isMounted.current) return;
      setAttendance(recordsByTrip.flat());
      setFilterGrade('All');
    } catch (err) {
      if (!isMounted.current) return;
      setApiError(isApiError(err)
        ? err.response?.data?.message || 'Failed to load attendance across all waves'
        : 'Failed to load attendance records');
      setAttendance([]);
    } finally {
      if (isMounted.current) setLoading(false);
    }
  }, [trips]);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  useEffect(() => {
    if (!isFirstPaint) {
      void fetchTrips(selectedDate, selectedTripType, filterRoute);
    }
  }, [selectedDate, selectedTripType, filterRoute, fetchTrips, isFirstPaint]);

  useEffect(() => {
    if (showAllWaves) {
      void fetchAllWaveAttendance();
    } else if (selectedTrip) {
      void fetchAttendance(selectedTrip.id);
    } else {
      setAttendance([]);
    }
  }, [selectedTrip, showAllWaves, fetchAttendance, fetchAllWaveAttendance]);

  // ── Update handler ───────────────────────────────────────────────────────
  const handleUpdate = async (id: number, payload: UpdatePayload) => {
    try {
      const updated = await apiService.updateAttendance(id, payload);
      setAttendance(prev => prev.map(r => r.id === id ? {
        ...updated,
        trip_wave: r.trip_wave,
        route_name: r.route_name,
        departure_time: r.departure_time,
      } : r));
    } catch (err) {
      console.error('Update error:', err);
      throw err;
    }
  };

  // ── Derived filter options ───────────────────────────────────────────────
  const stops = Array.from(new Set(attendance.map(r => r.stop_name)));

  // NEW: Derive unique grades from loaded attendance (no extra API call)
  const grades = Array.from(new Set(attendance.map(r => r.grade))).sort((a, b) => {
    const numA = parseInt(a.replace(/\D/g, ''), 10);
    const numB = parseInt(b.replace(/\D/g, ''), 10);
    return (isNaN(numA) || isNaN(numB)) ? a.localeCompare(b) : numA - numB;
  });

  // ── Filtered records — now includes grade filter ─────────────────────────
  const filtered = attendance.filter(r => {
    const q = searchQuery.toLowerCase();
    const matchSearch = !q ||
      r.student_name.toLowerCase().includes(q) ||
      r.admission_number.toLowerCase().includes(q) ||
      r.grade.toLowerCase().includes(q) ||
      r.stream.toLowerCase().includes(q) ||
      r.stop_name.toLowerCase().includes(q);
    const matchBoarding = filterBoarding === 'All' || r.boarding_status === filterBoarding;
    const matchStop = filterStop === 'All' || r.stop_name === filterStop;
    const matchGrade = filterGrade === 'All' || r.grade === filterGrade;
    const matchWave = filterWave === 'All' || String(r.trip_wave || 1) === filterWave;
    return matchSearch && matchBoarding && matchStop && matchGrade && matchWave;
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / LIST_PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleFiltered = filtered.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  );

  // ── Group by stop ────────────────────────────────────────────────────────
  const grouped: Record<string, AttendanceRecord[]> = {};
  if (groupByStop) {
    visibleFiltered.forEach(r => {
      if (!grouped[r.stop_name]) grouped[r.stop_name] = [];
      grouped[r.stop_name].push(r);
    });
  }
  const missedRecords = filtered.filter(
    r => r.boarding_status === 'Absent' || r.boarding_status === 'Missed Pickup'
  );
  const missedPageCount = Math.max(1, Math.ceil(missedRecords.length / LIST_PAGE_SIZE));
  const visibleLogPage = Math.min(logPage, missedPageCount);
  const visibleMissedRecords = missedRecords.slice(
    (visibleLogPage - 1) * LIST_PAGE_SIZE,
    visibleLogPage * LIST_PAGE_SIZE
  );

  const summary = computeSummary(showAllWaves && filterWave !== 'All'
    ? attendance.filter(record => String(record.trip_wave || 1) === filterWave)
    : attendance);
  const boardingPct = summary.total ? Math.round((summary.boarded / summary.total) * 100) : 0;
  const waveGroups = [1, 2, 3].map(wave => ({
    wave,
    label: getTripWaveGradeLabel(selectedTripType, wave),
    time: getTripWavePickupLabel(selectedTripType, wave),
    records: visibleFiltered.filter(record => Number(record.trip_wave || 1) === wave),
  })).filter(group => group.records.length > 0);

  // ── Active filter count badge ────────────────────────────────────────────
  const activeFilterCount = [
    filterRoute !== 'All',
    filterBoarding !== 'All',
    filterStop !== 'All',
    filterGrade !== 'All',
    filterWave !== 'All',
    searchQuery.trim() !== '',
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setFilterRoute('All');
    setFilterBoarding('All');
    setFilterStop('All');
    setFilterGrade('All');
    setFilterWave('All');
    setSearchQuery('');
  };

  return (
    <div className="sa-root">
      {/* ── Page Header ── */}
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">{section.heading}</h1>
          <p className="sa-page-desc">{section.description}</p>
        </div>
      </div>

      {!isFirstPaint && (
        <>
          {/* Error Banner */}
          {apiError && (
            <div className="sa-error-banner">
              {apiError}
              <button className="sa-error-dismiss" onClick={() => setApiError(null)}>✕</button>
            </div>
          )}

          {/* ── Filters Bar — Date, Trip Type, Route ── */}
          <div className="sa-filters-bar">
            <div className="sa-filters-left">
              <div className="sa-field-group">
                <label className="sa-field-label">Date</label>
                <input
                  type="date"
                  className="sa-input"
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                />
              </div>

              <div className="sa-field-group">
                <label className="sa-field-label">Trip</label>
                <div className="sa-toggle-group">
                  {(['Morning', 'Evening'] as const).map(t => (
                    <button
                      key={t}
                      className={`sa-toggle-btn${selectedTripType === t ? ' sa-toggle-btn--active' : ''}`}
                      onClick={() => {
                        setSelectedTripType(t);
                        setFilterWave('All');
                        setShowAllWaves(true);
                      }}
                    >
                      {t === 'Morning' ? (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
                          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                          <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
                          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                        </svg>
                      ) : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                        </svg>
                      )}
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── NEW: Route Filter ── */}
              <div className="sa-field-group">
                <label className="sa-field-label">Route</label>
                <div className="sa-select-wrap">
                  <svg className="sa-select-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 12h18M3 6h18M3 18h18" />
                  </svg>
                  <select
                    className="sa-select sa-select--with-icon"
                    value={filterRoute}
                    onChange={e => {
                      setFilterRoute(e.target.value);
                      setSelectedTrip(null);
                      setAttendance([]);
                    }}
                    disabled={routesLoading}
                  >
                    <option value="All">All Routes</option>
                    {routes.map(r => (
                      <option key={r.id} value={r.route_id}>{r.route_name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="sa-filters-right">
              <span className="sa-date-display">{formatDate(selectedDate)}</span>
            </div>
          </div>

          {/* Trip Selector */}
          <div className="sa-section">
            <h2 className="sa-section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="1" y="3" width="15" height="13" rx="1" /><path d="M16 8h4l3 3v5h-7V8z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" />
              </svg>
              Select Route / Trip
              {filterRoute !== 'All' && (
                <span className="sa-section-title__route-pill">
                  {routes.find(r => r.route_id === filterRoute)?.route_name ?? filterRoute}
                </span>
              )}
            </h2>
            {tripsLoading ? (
              <div className="sa-loading">Loading trips...</div>
            ) : trips.length === 0 ? (
              <EmptyState
                message="No trips found"
                sub={filterRoute !== 'All'
                  ? `No ${selectedTripType.toLowerCase()} trips for the selected route on ${formatDate(selectedDate)}`
                  : `No ${selectedTripType.toLowerCase()} trips scheduled for ${formatDate(selectedDate)}`}
              />
            ) : (
              <div className="sa-trip-grid">
                <button
                  type="button"
                  className={`sa-trip-card sa-trip-card--all${showAllWaves ? ' sa-trip-card--active' : ''}`}
                  onClick={() => setShowAllWaves(true)}
                >
                  <div className="sa-trip-card__top">
                    <span className="sa-trip-card__id">ALL WAVES</span>
                    <span className="sa-trip-badge">{trips.length} trips</span>
                  </div>
                  <div className="sa-trip-card__name">All {selectedTripType} Students</div>
                  <div className="sa-trip-card__meta">
                    <span>View students grouped by grade wave across {filterRoute === 'All' ? 'all routes' : (routes.find(route => route.route_id === filterRoute)?.route_name || 'this route')}</span>
                  </div>
                </button>
                {trips.map(trip => (
                  <button
                    key={trip.id}
                    className={`sa-trip-card${!showAllWaves && selectedTrip?.id === trip.id ? ' sa-trip-card--active' : ''}`}
                    onClick={() => {
                      setShowAllWaves(false);
                      setFilterWave('All');
                      setSelectedTrip(trip);
                    }}
                  >
                    <div className="sa-trip-card__top">
                      <span className="sa-trip-card__id">{trip.trip_id}</span>
                      <TripStatusBadge status={trip.status} />
                    </div>
                    <div className="sa-trip-card__name">{trip.route_name}</div>
                    <div className="sa-trip-card__meta">
                      <span>{trip.vehicle_plate}</span>
                      <span>{trip.driver_name}</span>
                      <span>{formatTime(trip.departure_time)}</span>
                      <span>{trip.trip_type === 'Morning'
                        ? (trip.trip_wave === 1 ? 'Grades 6–9' : trip.trip_wave === 2 ? 'Grades 3–5' : 'Playgroup–Grade 2')
                        : (trip.trip_wave === 1 ? 'Playgroup–Grade 2' : trip.trip_wave === 2 ? 'Grades 3–5' : 'Grades 6–9')}
                      </span>
                    </div>
                    <div className="sa-trip-card__progress">
                      <div className="sa-progress-bar">
                        <div
                          className="sa-progress-bar__fill"
                          style={{ width: `${trip.total_stops ? (trip.stops_completed / trip.total_stops) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="sa-trip-card__progress-text">{trip.stops_completed}/{trip.total_stops} stops</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Attendance Section */}
          {(showAllWaves || selectedTrip) && (
            <>
              {/* Summary Cards */}
              <div className="sa-summary-row">
                <div className="sa-stat-card">
                  <span className="sa-stat-card__value">{summary.total}</span>
                  <span className="sa-stat-card__label">Total Students</span>
                </div>
                <div className="sa-stat-card sa-stat-card--green">
                  <span className="sa-stat-card__value">{summary.boarded}</span>
                  <span className="sa-stat-card__label">Boarded</span>
                </div>
                <div className="sa-stat-card sa-stat-card--red">
                  <span className="sa-stat-card__value">{summary.absent}</span>
                  <span className="sa-stat-card__label">Absent</span>
                </div>
                <div className="sa-stat-card sa-stat-card--orange">
                  <span className="sa-stat-card__value">{summary.missed_pickup}</span>
                  <span className="sa-stat-card__label">Missed Pickup</span>
                </div>
                <div className="sa-stat-card sa-stat-card--purple">
                  <span className="sa-stat-card__value">{summary.parent_pickup}</span>
                  <span className="sa-stat-card__label">Parent Pickup</span>
                </div>
                <div className="sa-stat-card sa-stat-card--blue">
                  <span className="sa-stat-card__value">{boardingPct}%</span>
                  <span className="sa-stat-card__label">Boarding Rate</span>
                </div>
              </div>

              {/* Tabs */}
              <div className="sa-tabs">
                <button
                  className={`sa-tab${activeTab === 'attendance' ? ' sa-tab--active' : ''}`}
                  onClick={() => setActiveTab('attendance')}
                >
                  Attendance Register
                </button>
                <button
                  className={`sa-tab${activeTab === 'log' ? ' sa-tab--active' : ''}`}
                  onClick={() => setActiveTab('log')}
                >
                  Missed / Absent Log
                </button>
              </div>

              {activeTab === 'attendance' && (
                <div className="sa-section">
                  {/* ── Table Controls — search, status, stop, grade (NEW) ── */}
                  <div className="sa-table-controls">
                    <div className="sa-search-wrap">
                      <svg className="sa-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                      <input
                        className="sa-search-input"
                        placeholder="Search student name or admission no..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                      />
                      {searchQuery && (
                        <button className="sa-search-clear" onClick={() => setSearchQuery('')} title="Clear search">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      )}
                    </div>

                    <select className="sa-select" value={filterBoarding} onChange={e => setFilterBoarding(e.target.value)}>
                      <option value="All">All Statuses</option>
                      <option value="Boarded">Boarded</option>
                      <option value="Absent">Absent</option>
                      <option value="Missed Pickup">Missed Pickup</option>
                      <option value="Parent Pickup">Parent Pickup</option>
                    </select>

                    <select className="sa-select" value={filterStop} onChange={e => setFilterStop(e.target.value)}>
                      <option value="All">All Stops</option>
                      {stops.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>

                    {/* ── NEW: Grade Filter ── */}
                    <select
                      className="sa-select"
                      value={filterGrade}
                      onChange={e => setFilterGrade(e.target.value)}
                      disabled={grades.length === 0}
                    >
                      <option value="All">All Grades</option>
                      {grades.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>

                    {showAllWaves && (
                      <select className="sa-select" value={filterWave} onChange={e => setFilterWave(e.target.value)}>
                        <option value="All">All Waves</option>
                        {[1, 2, 3].map(wave => {
                          const label = selectedTripType === 'Morning'
                            ? (wave === 1 ? 'Grades 6–9' : wave === 2 ? 'Grades 3–5' : 'Playgroup–Grade 2')
                            : (wave === 1 ? 'Playgroup–Grade 2' : wave === 2 ? 'Grades 3–5' : 'Grades 6–9');
                          const time = selectedTripType === 'Morning'
                            ? (wave === 1 ? '5:00 AM' : wave === 2 ? '6:00 AM' : '7:00 AM')
                            : (wave === 1 ? '3:00 PM' : wave === 2 ? '4:00 PM' : '5:00 PM');
                          return <option key={wave} value={wave}>{label} · {time}</option>;
                        })}
                      </select>
                    )}

                    <button
                      className={`sa-btn sa-btn--ghost sa-btn--sm${groupByStop ? ' sa-btn--active' : ''}`}
                      onClick={() => setGroupByStop(v => !v)}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" />
                        <line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
                      </svg>
                      Group by Stop
                    </button>

                    {/* ── NEW: Clear all filters ── */}
                    {activeFilterCount > 0 && (
                      <button className="sa-btn sa-btn--ghost sa-btn--sm sa-btn--clear" onClick={clearAllFilters}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                        Clear filters
                        <span className="sa-filter-count">{activeFilterCount}</span>
                      </button>
                    )}
                  </div>

                  {/* ── NEW: Active filter pills ── */}
                  {activeFilterCount > 0 && (
                    <div className="sa-filter-pills">
                      {filterRoute !== 'All' && (
                        <span className="sa-filter-pill">
                          Route: {routes.find(r => r.route_id === filterRoute)?.route_name ?? filterRoute}
                          <button onClick={() => setFilterRoute('All')}>×</button>
                        </span>
                      )}
                      {filterBoarding !== 'All' && (
                        <span className="sa-filter-pill">
                          Status: {filterBoarding}
                          <button onClick={() => setFilterBoarding('All')}>×</button>
                        </span>
                      )}
                      {filterStop !== 'All' && (
                        <span className="sa-filter-pill">
                          Stop: {filterStop}
                          <button onClick={() => setFilterStop('All')}>×</button>
                        </span>
                      )}
                      {filterGrade !== 'All' && (
                        <span className="sa-filter-pill">
                          Grade: {filterGrade}
                          <button onClick={() => setFilterGrade('All')}>×</button>
                        </span>
                      )}
                      {filterWave !== 'All' && (
                        <span className="sa-filter-pill">
                          Wave: {waveGroups.find(group => String(group.wave) === filterWave)?.label || `Wave ${filterWave}`}
                          <button onClick={() => setFilterWave('All')}>×</button>
                        </span>
                      )}
                      {searchQuery && (
                        <span className="sa-filter-pill">
                          Search: "{searchQuery}"
                          <button onClick={() => setSearchQuery('')}>×</button>
                        </span>
                      )}
                      <span className="sa-filter-results">
                        {filtered.length} of {attendance.length} students
                      </span>
                    </div>
                  )}

                  {loading ? (
                    <div className="sa-loading">Loading attendance records...</div>
                  ) : filtered.length === 0 ? (
                    <EmptyState message="No records found" sub="Try adjusting your filters" />
                  ) : showAllWaves ? (
                    waveGroups.map(group => {
                      const waveStopGroups: Record<string, AttendanceRecord[]> = {};
                      if (groupByStop) {
                        group.records.forEach(record => {
                          if (!waveStopGroups[record.stop_name]) waveStopGroups[record.stop_name] = [];
                          waveStopGroups[record.stop_name].push(record);
                        });
                      }
                      return (
                        <div className="sa-wave-group" key={group.wave}>
                          <div className="sa-wave-group__header">
                            <strong>{group.label}</strong>
                            <span>{selectedTripType} · {group.time} · Wave {group.wave}</span>
                            <span>{group.records.length} student{group.records.length !== 1 ? 's' : ''}</span>
                          </div>
                          {groupByStop ? Object.entries(waveStopGroups).map(([stopName, records]) => (
                            <div key={stopName} className="sa-stop-group">
                              <div className="sa-stop-group__header">
                                <span>{stopName}</span>
                                <span className="sa-stop-group__count">{records.length} student{records.length !== 1 ? 's' : ''}</span>
                              </div>
                              <AttendanceTable records={records} onEdit={setEditingRecord} showRoute={filterRoute === 'All'} session={selectedTripType} showWaveMismatch />
                            </div>
                          )) : (
                            <AttendanceTable records={group.records} onEdit={setEditingRecord} showRoute={filterRoute === 'All'} session={selectedTripType} showWaveMismatch />
                          )}
                        </div>
                      );
                    })
                  ) : groupByStop ? (
                    Object.entries(grouped).map(([stopName, records]) => (
                      <div key={stopName} className="sa-stop-group">
                        <div className="sa-stop-group__header">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
                          </svg>
                          <span>{stopName}</span>
                          <span className="sa-stop-group__count">{records.length} student{records.length !== 1 ? 's' : ''}</span>
                        </div>
                        <AttendanceTable records={records} onEdit={setEditingRecord} session={selectedTripType} showWaveMismatch />
                      </div>
                    ))
                  ) : (
                    <AttendanceTable records={visibleFiltered} onEdit={setEditingRecord} session={selectedTripType} showWaveMismatch />
                  )}
                  {!loading && filtered.length > 0 && (
                    <ListPagination
                      page={visiblePage}
                      totalItems={filtered.length}
                      onPageChange={setCurrentPage}
                      itemLabel="students"
                    />
                  )}
                </div>
              )}

              {activeTab === 'log' && (
                <div className="sa-section">
                  <MissedLog records={visibleMissedRecords} />
                  <ListPagination
                    page={visibleLogPage}
                    totalItems={missedRecords.length}
                    onPageChange={setLogPage}
                    itemLabel="missed pickup records"
                  />
                </div>
              )}
            </>
          )}

          {/* Edit Modal */}
          {editingRecord && (
            <UpdateModal
              record={editingRecord}
              onClose={() => setEditingRecord(null)}
              onSave={handleUpdate}
            />
          )}
        </>
      )}
    </div>
  );
};

export default StudentAttendance;
