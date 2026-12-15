import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { API_BASE_URL } from '../../../../../lib/api';
import { formatDateTimeInAppTimeZone } from '../../../../../utils/dateTime';
import './AuditLogsTab.css';

interface AuditLog {
  id: number;
  actorUserId: number | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  domain: string;
  entityType: string;
  entityId: number | string;
  relatedEntityName?: string | null;
  action: string;
  actionDetails: string | null;
  previousStateJson: string | null;
  newStateJson: string | null;
  changesSummary: string | Record<string, { from: unknown; to: unknown }> | null;
  severity: string;
  complianceRelevant: boolean;
  createdAt: string;
}

interface AuditUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
}

const AuditLogsTab = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<AuditUser[]>([]);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  const [filters, setFilters] = useState({
    userId: '',
    domain: '',
    entityType: '',
    action: '',
    startDate: '',
    endDate: '',
  });

  useEffect(() => {
    fetchAuditLogs();
  }, [page, filters]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const token = localStorage.getItem('soho_auth_token');
        const response = await axios.get(`${API_BASE_URL}/users`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setUsers(response.data.data.users || []);
      } catch {
        setUsers([]);
      }
    };
    fetchUsers();
  }, []);

  useEffect(() => {
    if (!selectedLog) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedLog(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedLog]);

  const fetchAuditLogs = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('soho_auth_token');
      const params: any = { page, pageSize: 10 };
      
      if (filters.userId) params.userId = filters.userId;
      if (filters.domain) params.domain = filters.domain;
      if (filters.entityType) params.entityType = filters.entityType;
      if (filters.action) params.action = filters.action;
      if (filters.startDate) params.startDate = filters.startDate;
      if (filters.endDate) params.endDate = filters.endDate;

      const response = await axios.get(`${API_BASE_URL}/transport-manager/logs`, {
        headers: { Authorization: `Bearer ${token}` },
        params,
      });
      
      setLogs(response.data.data.logs || []);
      setTotalPages(response.data.data.pagination?.totalPages || 1);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch audit logs');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFilters({ ...filters, [e.target.name]: e.target.value });
    setPage(1);
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return '#dc2626';
      case 'high': return '#f97316';
      case 'medium': return '#f59e0b';
      case 'low': return '#10b981';
      case 'info': return '#3b82f6';
      default: return '#6b7280';
    }
  };

  const humanize = (value: string) => value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

  const readChanges = (changes: AuditLog['changesSummary']) => {
    if (!changes) return [];
    try {
      const parsed = typeof changes === 'string' ? JSON.parse(changes) : changes;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
      return Object.entries(parsed as Record<string, { from?: unknown; to?: unknown }>);
    } catch {
      return [];
    }
  };

  const describeValue = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return 'Not set';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (Array.isArray(value)) return value.map(describeValue).join(', ');
    if (typeof value === 'object') {
      return Object.entries(value as Record<string, unknown>)
        .map(([key, nestedValue]) => `${humanize(key)}: ${describeValue(nestedValue)}`)
        .join('; ');
    }
    return String(value);
  };

  const actorName = (log: AuditLog) =>
    [log.firstName, log.lastName].filter(Boolean).join(' ') || log.email || 'System';

  const formatDate = (date: string) => formatDateTimeInAppTimeZone(date);

  const actionSummary = (log: AuditLog) => {
    const actionName = log.action.toLowerCase().replace(/[_-]+/g, ' ');
    const numericId = String(log.entityId).trim();
    const recordReference = numericId && !Number.isNaN(Number(numericId))
      ? ` (Record #${numericId})`
      : '';
    if (log.entityType === 'student_attendance' && log.relatedEntityName) {
      const attendanceAction = actionName === 'attendance update' ? 'updated attendance for' : 'changed attendance for';
      return `${actorName(log)} ${attendanceAction} ${log.relatedEntityName}${recordReference}`;
    }

    const entityLabel = log.relatedEntityName
      ? `${humanize(log.entityType)} ${log.relatedEntityName}${recordReference}`
      : `${humanize(log.entityType)}${recordReference}`;
    const action = ({
      create: 'created',
      update: 'updated',
      delete: 'deleted',
      approve: 'approved',
      reject: 'rejected',
      assign: 'assigned',
      status_change: 'changed the status of',
    } as Record<string, string>)[actionName] || `performed ${actionName} on`;
    return `${actorName(log)} ${action} ${entityLabel}`;
  };

  if (loading) return <div className="loading">Loading audit logs...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="audit-logs">
      <div className="header">
        <h2>Audit Logs</h2>
        <div className="filters">
          <select
            name="userId"
            value={filters.userId}
            onChange={handleFilterChange}
            className="filter-input"
            aria-label="Filter by user name"
          >
            <option value="">All names</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {[user.firstName, user.lastName].filter(Boolean).join(' ') || user.email}
              </option>
            ))}
          </select>
          <input
            type="text"
            name="domain"
            placeholder="Domain"
            value={filters.domain}
            onChange={handleFilterChange}
            className="filter-input"
          />
          <input
            type="text"
            name="entityType"
            placeholder="Entity Type"
            value={filters.entityType}
            onChange={handleFilterChange}
            className="filter-input"
          />
          <input
            type="text"
            name="action"
            placeholder="Action"
            value={filters.action}
            onChange={handleFilterChange}
            className="filter-input"
          />
          <input
            type="date"
            name="startDate"
            value={filters.startDate}
            onChange={handleFilterChange}
            className="filter-input"
          />
          <input
            type="date"
            name="endDate"
            value={filters.endDate}
            onChange={handleFilterChange}
            className="filter-input"
          />
          <button className="btn-clear" onClick={() => {
            setFilters({ userId: '', domain: '', entityType: '', action: '', startDate: '', endDate: '' });
            setPage(1);
          }}>
            Clear Filters
          </button>
        </div>
      </div>

      <div className="logs-table">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Name</th>
              <th>Activity</th>
              <th>Severity</th>
              <th><span className="visually-hidden">Details</span></th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="no-data">No audit logs found</td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDate(log.createdAt)}</td>
                  <td>{actorName(log)}</td>
                  <td>{actionSummary(log)}</td>
                  <td>
                    <span 
                      className="severity-badge"
                      style={{ backgroundColor: getSeverityColor(log.severity) }}
                    >
                      {humanize(log.severity)}
                    </span>
                  </td>
                  <td><button type="button" className="btn-view-log" onClick={() => setSelectedLog(log)}>View</button></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {logs.length > 0 && (
        <div className="pagination">
          <button 
            className="btn-page"
            disabled={page === 1}
            onClick={() => setPage(p => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="page-info">Page {page} of {totalPages}</span>
          <button 
            className="btn-page"
            disabled={page === totalPages}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      )}

      {selectedLog && createPortal(
        <div className="audit-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedLog(null);
        }}>
          <section className="audit-modal" role="dialog" aria-modal="true" aria-labelledby="audit-modal-title">
            <div className="audit-modal__header">
              <div>
                <p className="audit-modal__eyebrow">{humanize(selectedLog.domain)} · {formatDate(selectedLog.createdAt)}</p>
                <h3 id="audit-modal-title">{actionSummary(selectedLog)}</h3>
              </div>
              <button type="button" className="audit-modal__close" onClick={() => setSelectedLog(null)} aria-label="Close audit log details">×</button>
            </div>
            <div className="audit-modal__content">
              <p><strong>By:</strong> {actorName(selectedLog)}</p>
              {selectedLog.actionDetails && (
                <p><strong>Details:</strong> {selectedLog.actionDetails.replace(/\s*->\s*/g, ' changed to ')}</p>
              )}
              {readChanges(selectedLog.changesSummary).length > 0 && (
                <div>
                  <strong>Changes</strong>
                  <ul className="change-summary">
                    {readChanges(selectedLog.changesSummary).map(([field, change]) => (
                      <li key={field}><strong>{humanize(field)}:</strong> {describeValue(change.from)} → {describeValue(change.to)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {!selectedLog.actionDetails && readChanges(selectedLog.changesSummary).length === 0 && (
                <p>{actionSummary(selectedLog)}.</p>
              )}
              <div className="audit-modal__meta">
                <span className="severity-badge" style={{ backgroundColor: getSeverityColor(selectedLog.severity) }}>{humanize(selectedLog.severity)}</span>
                <span>{selectedLog.complianceRelevant ? 'Compliance relevant' : 'General activity'}</span>
              </div>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
};

export default AuditLogsTab;
