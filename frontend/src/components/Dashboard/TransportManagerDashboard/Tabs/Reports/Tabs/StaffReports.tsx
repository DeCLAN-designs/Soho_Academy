import { useState, useEffect } from 'react';
import axios from 'axios';
import { getTodayInAppTimeZone } from '../../../../../../utils/dateTime';
import { API_BASE_URL } from '../../../../../../lib/api';
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination';
import './StaffReports.css';

interface StaffStat {
  role: string;
  total_staff: number;
  active_staff: number;
  inactive_staff: number;
}

interface StaffAttendance {
  firstName: string;
  lastName: string;
  role: string;
  total_days: number;
  days_present: number;
  attendance_rate: number;
}

interface StaffIncident {
  firstName: string;
  lastName: string;
  role: string;
  incident_count: number;
}

const StaffReports = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [staffStats, setStaffStats] = useState<StaffStat[]>([]);
  const [staffAttendance, setStaffAttendance] = useState<StaffAttendance[]>([]);
  const [staffIncidents, setStaffIncidents] = useState<StaffIncident[]>([]);
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendancePage, setAttendancePage] = useState(1);
  const [incidentSearch, setIncidentSearch] = useState('');
  const [incidentPage, setIncidentPage] = useState(1);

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

      const response = await axios.get(`${API_BASE_URL}/transport-manager/reports/staff`, {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      
      setStaffStats(response.data.data.staffStats || []);
      setStaffAttendance(response.data.data.staffAttendance || []);
      setStaffIncidents(response.data.data.staffIncidents || []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch staff reports');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    const csvContent = [
      ['Staff Statistics', '', '', ''],
      ['Role', 'Total', 'Active', 'Inactive'],
      ...staffStats.map(s => [s.role, s.total_staff, s.active_staff, s.inactive_staff]),
      ['', '', '', ''],
      ['Staff Attendance', '', '', ''],
      ['Name', 'Role', 'Total Days', 'Days Present', 'Attendance Rate %'],
      ...staffAttendance.map(s => [
        `${s.firstName} ${s.lastName}`,
        s.role,
        s.total_days,
        s.days_present,
        s.attendance_rate
      ]),
      ['', '', '', ''],
      ['Staff Incidents', '', '', ''],
      ['Name', 'Role', 'Incident Count'],
      ...staffIncidents.map(s => [
        `${s.firstName} ${s.lastName}`,
        s.role,
        s.incident_count
      ]),
    ].map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-report-${getTodayInAppTimeZone()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredAttendance = staffAttendance.filter(staff => {
    const query = attendanceSearch.trim().toLowerCase();
    return !query || [
      staff.firstName,
      staff.lastName,
      staff.role,
    ].some(value => value.toLowerCase().includes(query));
  });
  const attendancePageCount = Math.max(1, Math.ceil(filteredAttendance.length / LIST_PAGE_SIZE));
  const visibleAttendancePage = Math.min(attendancePage, attendancePageCount);
  const visibleAttendance = filteredAttendance.slice(
    (visibleAttendancePage - 1) * LIST_PAGE_SIZE,
    visibleAttendancePage * LIST_PAGE_SIZE
  );
  const filteredIncidents = staffIncidents.filter(staff => {
    const query = incidentSearch.trim().toLowerCase();
    return !query || [
      staff.firstName,
      staff.lastName,
      staff.role,
    ].some(value => value.toLowerCase().includes(query));
  });
  const incidentPageCount = Math.max(1, Math.ceil(filteredIncidents.length / LIST_PAGE_SIZE));
  const visibleIncidentPage = Math.min(incidentPage, incidentPageCount);
  const visibleIncidents = filteredIncidents.slice(
    (visibleIncidentPage - 1) * LIST_PAGE_SIZE,
    visibleIncidentPage * LIST_PAGE_SIZE
  );

  if (loading) return <div className="loading">Loading staff reports...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="staff-reports">
      <div className="header">
        <h2>Staff Reports</h2>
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

      <div className="staff-stats">
        <h3>Staff Statistics</h3>
        {staffStats.length === 0 ? (
          <div className="no-data">No staff statistics available</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Role</th>
                <th>Total Staff</th>
                <th>Active</th>
                <th>Inactive</th>
              </tr>
            </thead>
            <tbody>
              {staffStats.map((stat, idx) => (
                <tr key={idx}>
                  <td>{stat.role}</td>
                  <td><strong>{stat.total_staff}</strong></td>
                  <td className="success">{stat.active_staff}</td>
                  <td className="warning">{stat.inactive_staff}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="staff-attendance">
        <h3>Staff Attendance</h3>
        <input
          type="search"
          className="list-report-search"
          placeholder="Search staff member or role..."
          aria-label="Search staff attendance"
          value={attendanceSearch}
          onChange={event => {
            setAttendanceSearch(event.target.value);
            setAttendancePage(1);
          }}
        />
        {filteredAttendance.length === 0 ? (
          <div className="no-data">No attendance data available</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Total Days</th>
                <th>Days Present</th>
                <th>Attendance Rate</th>
              </tr>
            </thead>
            <tbody>
              {visibleAttendance.map((staff, idx) => (
                <tr key={idx}>
                  <td>{staff.firstName} {staff.lastName}</td>
                  <td>{staff.role}</td>
                  <td>{staff.total_days}</td>
                  <td>{staff.days_present}</td>
                  <td>
                    <span className={`rate-badge ${staff.attendance_rate >= 90 ? 'high' : staff.attendance_rate >= 70 ? 'medium' : 'low'}`}>
                      {staff.attendance_rate}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ListPagination
          page={visibleAttendancePage}
          totalItems={filteredAttendance.length}
          onPageChange={setAttendancePage}
          itemLabel="staff records"
        />
      </div>

      <div className="staff-incidents">
        <h3>Staff Incidents</h3>
        <input
          type="search"
          className="list-report-search"
          placeholder="Search staff member or role..."
          aria-label="Search staff incidents"
          value={incidentSearch}
          onChange={event => {
            setIncidentSearch(event.target.value);
            setIncidentPage(1);
          }}
        />
        {filteredIncidents.length === 0 ? (
          <div className="no-data">No incident data available</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Incident Count</th>
              </tr>
            </thead>
            <tbody>
              {visibleIncidents.map((staff, idx) => (
                <tr key={idx}>
                  <td>{staff.firstName} {staff.lastName}</td>
                  <td>{staff.role}</td>
                  <td>
                    <span className={`incident-badge ${staff.incident_count > 5 ? 'high' : staff.incident_count > 2 ? 'medium' : 'low'}`}>
                      {staff.incident_count}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <ListPagination
          page={visibleIncidentPage}
          totalItems={filteredIncidents.length}
          onPageChange={setIncidentPage}
          itemLabel="incident records"
        />
      </div>
    </div>
  );
};

export default StaffReports;
