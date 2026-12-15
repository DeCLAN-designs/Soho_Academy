import { useState, useEffect } from 'react';
import axios from 'axios';
import { getTodayInAppTimeZone } from '../../../../../../utils/dateTime';
import { API_BASE_URL } from '../../../../../../lib/api';
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination';
import './OperationalReports.css';

interface TripStats {
  total_trips: number;
  completed_trips: number;
  cancelled_trips: number;
  in_progress_trips: number;
}

interface AttendanceStats {
  total_records: number;
  boarded: number;
  alighted: number;
  not_boarded: number;
}

interface RoutePerformance {
  route_name: string;
  trip_count: number;
  avg_trip_duration_minutes: number | null;
}

const OperationalReports = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [tripStats, setTripStats] = useState<TripStats | null>(null);
  const [attendanceStats, setAttendanceStats] = useState<AttendanceStats | null>(null);
  const [routePerformance, setRoutePerformance] = useState<RoutePerformance[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    fetchReports();
  }, [startDate, endDate]);

  const fetchReports = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('soho_auth_token');
      const params: any = {};
      
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const response = await axios.get(`${API_BASE_URL}/transport-manager/reports/operational`, {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      
      setTripStats(response.data.data.tripStats);
      setAttendanceStats(response.data.data.attendanceStats);
      setRoutePerformance(response.data.data.routePerformance || []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch operational reports');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    const csvContent = [
      ['Trip Statistics', '', '', ''],
      ['Total Trips', tripStats?.total_trips || 0],
      ['Completed', tripStats?.completed_trips || 0],
      ['Cancelled', tripStats?.cancelled_trips || 0],
      ['In Progress', tripStats?.in_progress_trips || 0],
      ['', '', '', ''],
      ['Attendance Statistics', '', '', ''],
      ['Total Records', attendanceStats?.total_records || 0],
      ['Boarded', attendanceStats?.boarded || 0],
      ['Alighted', attendanceStats?.alighted || 0],
      ['Not Boarded', attendanceStats?.not_boarded || 0],
      ['', '', '', ''],
      ['Route Performance', '', '', ''],
      ['Route', 'Trips', 'Avg Duration (min)'],
      ...routePerformance.map(r => [r.route_name, r.trip_count, r.avg_trip_duration_minutes || 'N/A']),
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `operational-report-${getTodayInAppTimeZone()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredRoutes = routePerformance.filter(route => {
    const query = searchTerm.trim().toLowerCase();
    return !query || route.route_name.toLowerCase().includes(query);
  });
  const pageCount = Math.max(1, Math.ceil(filteredRoutes.length / LIST_PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleRoutes = filteredRoutes.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  );

  if (loading) return <div className="loading">Loading operational reports...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="operational-reports">
      <div className="header">
        <h2>Operational Reports</h2>
        <div className="date-filters">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="date-input"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="date-input"
          />
          <button className="btn-export" onClick={handleExport}>
            Export CSV
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <h3>Trip Statistics</h3>
          <div className="stat-row">
            <span>Total Trips</span>
            <strong>{tripStats?.total_trips || 0}</strong>
          </div>
          <div className="stat-row">
            <span>Completed</span>
            <strong className="success">{tripStats?.completed_trips || 0}</strong>
          </div>
          <div className="stat-row">
            <span>Cancelled</span>
            <strong className="warning">{tripStats?.cancelled_trips || 0}</strong>
          </div>
          <div className="stat-row">
            <span>In Progress</span>
            <strong className="info">{tripStats?.in_progress_trips || 0}</strong>
          </div>
        </div>

        <div className="stat-card">
          <h3>Attendance Statistics</h3>
          <div className="stat-row">
            <span>Total Records</span>
            <strong>{attendanceStats?.total_records || 0}</strong>
          </div>
          <div className="stat-row">
            <span>Boarded</span>
            <strong className="success">{attendanceStats?.boarded || 0}</strong>
          </div>
          <div className="stat-row">
            <span>Alighted</span>
            <strong className="success">{attendanceStats?.alighted || 0}</strong>
          </div>
          <div className="stat-row">
            <span>Not Boarded</span>
            <strong className="danger">{attendanceStats?.not_boarded || 0}</strong>
          </div>
        </div>
      </div>

      <div className="route-performance">
        <h3>Route Performance</h3>
        <input
          type="search"
          className="list-report-search"
          placeholder="Search routes..."
          aria-label="Search route performance"
          value={searchTerm}
          onChange={event => {
            setSearchTerm(event.target.value);
            setCurrentPage(1);
          }}
        />
        {filteredRoutes.length === 0 ? (
          <div className="no-data">No route performance data available</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Route</th>
                <th>Trips</th>
                <th>Avg Duration (min)</th>
              </tr>
            </thead>
            <tbody>
              {visibleRoutes.map((route, idx) => (
                <tr key={idx}>
                  <td>{route.route_name}</td>
                  <td>{route.trip_count}</td>
                  <td>{route.avg_trip_duration_minutes ? route.avg_trip_duration_minutes.toFixed(1) : 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ListPagination
          page={visiblePage}
          totalItems={filteredRoutes.length}
          onPageChange={setCurrentPage}
          itemLabel="routes"
        />
      </div>
    </div>
  );
};

export default OperationalReports;
