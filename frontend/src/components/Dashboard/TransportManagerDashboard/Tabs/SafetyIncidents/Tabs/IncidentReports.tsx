import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatDateInAppTimeZone, formatDateTimeInAppTimeZone } from '../../../../../../utils/dateTime';
import { API_BASE_URL } from '../../../../../../lib/api';
import axios from 'axios';
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination';
import './IncidentReports.css';

interface IncidentReport {
  id: number;
  incidentDate: string;
  incidentTime: string;
  pointOfIncident: string;
  childrenInvolved: string;
  description: string;
  actionTaken: string;
  numberPlate: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdBy: string;
  createdByUserId: number;
  uploads: { id: number; fileName: string; fileUrl: string }[];
}

const IncidentReports = () => {
  const [reports, setReports] = useState<IncidentReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'All' | IncidentReport['status']>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedReport, setSelectedReport] = useState<IncidentReport | null>(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState('');

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('soho_auth_token');
      const response = await axios.get(`${API_BASE_URL}/incidents/all/reports`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setReports((response.data.data.reports || []).map((report: IncidentReport) => ({
        ...report,
        createdBy: report.createdBy || `User #${report.createdByUserId}`,
        uploads: report.uploads || [],
      })));
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch incident reports');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async () => {
    if (!selectedReport || !newStatus) return;

    try {
      const token = localStorage.getItem('soho_auth_token');
      await axios.patch(
        `${API_BASE_URL}/incidents/reports/${selectedReport.id}/status`,
        { status: newStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setShowStatusModal(false);
      setSelectedReport(null);
      setNewStatus('');
      fetchReports();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update status');
    }
  };

  const filteredReports = reports.filter(report => {
    const query = searchTerm.trim().toLowerCase();
    const matchesStatus = filter === 'All' || report.status === filter;
    const matchesQuery =
      !query ||
      [
        report.pointOfIncident,
        report.childrenInvolved,
        report.description,
        report.createdBy,
        report.numberPlate,
        report.status,
      ].some(value => value?.toLowerCase().includes(query));
    return matchesStatus && matchesQuery;
  });
  const pageCount = Math.max(1, Math.ceil(filteredReports.length / LIST_PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleReports = filteredReports.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Pending': return '#f59e0b';
      case 'Approved': return '#10b981';
      case 'Rejected': return '#ef4444';
      default: return '#6b7280';
    }
  };

  if (loading) return <div className="loading">Loading incident reports...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="incident-reports">
      <div className="header">
        <h2>Incident Reports</h2>
        <div className="filters">
          <select 
            value={filter} 
            onChange={(e) => {
              setFilter(e.target.value as typeof filter);
              setCurrentPage(1);
            }}
            className="filter-select"
          >
            <option value="All">All Status</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
          <input
            type="search"
            className="filter-select"
            placeholder="Search reports..."
            value={searchTerm}
            onChange={event => {
              setSearchTerm(event.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      <div className="reports-grid">
        {filteredReports.length === 0 ? (
          <div className="no-data">No incident reports found</div>
        ) : (
          visibleReports.map((report) => (
            <div key={report.id} className="report-card">
              <div className="report-header">
                <span className="incident-type">{report.pointOfIncident}</span>
                <span 
                  className="status-badge" 
                  style={{ backgroundColor: getStatusColor(report.status) }}
                >
                  {report.status}
                </span>
              </div>
              <ListPagination
                page={visiblePage}
                totalItems={filteredReports.length}
                onPageChange={setCurrentPage}
                itemLabel="incident reports"
              />
              <div className="report-body">
                <p className="description">{report.description}</p>
                <div className="report-details">
                  <span className="detail">
                    <strong>Location:</strong> {report.pointOfIncident}
                  </span>
                  <span className="detail">
                    <strong>Date:</strong> {formatDateInAppTimeZone(report.incidentDate)} {report.incidentTime}
                  </span>
                  {report.numberPlate && (
                    <span className="detail">
                      <strong>Vehicle:</strong> {report.numberPlate}
                    </span>
                  )}
                  <span className="detail">
                    <strong>Reported by:</strong> {report.createdBy}
                  </span>
                </div>
                {report.uploads.length > 0 && (
                  <div className="photos">
                    <strong>Photos:</strong> {report.uploads.length} attached
                  </div>
                )}
              </div>
              <div className="report-actions">
                <button 
                  className="btn-view"
                  onClick={() => setSelectedReport(report)}
                >
                  View Details
                </button>
                <button 
                  className="btn-update"
                  onClick={() => {
                    setSelectedReport(report);
                    setNewStatus(report.status);
                    setShowStatusModal(true);
                  }}
                >
                  Update Status
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {selectedReport && !showStatusModal && (
        createPortal(<div className="modal-overlay" onClick={() => setSelectedReport(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Incident Report Details</h3>
              <button className="close-btn" onClick={() => setSelectedReport(null)}>×</button>
            </div>
            <div className="modal-body">
              <div className="detail-row">
                <label>Point of Incident:</label>
                <span>{selectedReport.pointOfIncident}</span>
              </div>
              <div className="detail-row">
                <label>Status:</label>
                <span style={{ color: getStatusColor(selectedReport.status) }}>
                  {selectedReport.status}
                </span>
              </div>
              <div className="detail-row">
                <label>Description:</label>
                <span>{selectedReport.description}</span>
              </div>
              <div className="detail-row">
                <label>Location:</label>
                <span>{selectedReport.pointOfIncident}</span>
              </div>
              <div className="detail-row">
                <label>Date:</label>
                <span>{formatDateTimeInAppTimeZone(`${selectedReport.incidentDate}T${selectedReport.incidentTime}`)}</span>
              </div>
              {selectedReport.numberPlate && (
                <div className="detail-row">
                  <label>Vehicle:</label>
                  <span>{selectedReport.numberPlate}</span>
                </div>
              )}
              <div className="detail-row">
                <label>Reported by:</label>
                <span>{selectedReport.createdBy}</span>
              </div>
              {selectedReport.uploads.length > 0 && (
                <div className="photos-section">
                  <label>Attached Photos:</label>
                  <div className="photo-grid">
                    {selectedReport.uploads.map((upload) => (
                      <a key={upload.id} href={upload.fileUrl} target="_blank" rel="noreferrer">
                        <img src={upload.fileUrl} alt={upload.fileName || 'Incident photo'} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
              <div className="detail-row">
                <label>Children involved:</label>
                <span>{selectedReport.childrenInvolved}</span>
              </div>
              <div className="detail-row">
                <label>Action taken:</label>
                <span>{selectedReport.actionTaken}</span>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}

      {showStatusModal && selectedReport && (
        createPortal(<div className="modal-overlay" onClick={() => setShowStatusModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Update Incident Status</h3>
              <button className="close-btn" onClick={() => setShowStatusModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="detail-row">
                <label>Current Status:</label>
                <span>{selectedReport.status}</span>
              </div>
              <div className="form-group">
                <label>New Status:</label>
                <select 
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                >
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>
              <div className="modal-actions">
                <button className="btn-cancel" onClick={() => setShowStatusModal(false)}>
                  Cancel
                </button>
                <button className="btn-confirm" onClick={handleStatusUpdate}>
                  Update Status
                </button>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}
    </div>
  );
};

export default IncidentReports;
