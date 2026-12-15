import { useState } from 'react';
import { formatDateInAppTimeZone } from '../../../../../utils/dateTime';
import { createPortal } from 'react-dom';
import { useFuelManagement, type FuelRequest } from '../FuelManagement/FuelManagementContext';
import ListPagination, { LIST_PAGE_SIZE } from '../../../shared/ListPagination';
import './FuelApprovalsTab.css';

const FuelApprovalsTab = () => {
  const { requests, vehicleDetails, loading, approveRequest, rejectRequest } = useFuelManagement();
  const [selectedRequest, setSelectedRequest] = useState<FuelRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const allPendingRequests = requests.filter(r => r.status === 'Pending');
  const pendingRequests = allPendingRequests.filter(r => {
    const query = searchTerm.trim().toLowerCase();
    return !query || [
      r.numberPlate,
      r.requestedBy,
      r.id.toString(),
      r.requestType,
      r.category,
      r.description,
    ].some(value => value?.toLowerCase().includes(query));
  });
  const pageCount = Math.max(1, Math.ceil(pendingRequests.length / LIST_PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleRequests = pendingRequests.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  );

  const fmt = (n: number): string => {
    if (!n && n !== 0) return '0';
    return n.toLocaleString('en-KE');
  };

  const fmtCost = (n: number): string => {
    if (!n && n !== 0) return 'KES 0';
    return `KES ${n.toLocaleString('en-KE')}`;
  };

  const fmtDate = (d: string): string => {
    if (!d) return 'N/A';
    try {
      return formatDateInAppTimeZone(d, { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return 'Invalid date';
    }
  };

  const handleApprove = async (req: FuelRequest) => {
    try {
      await approveRequest(req);
    } catch (err) {
      console.error('Error approving request:', err);
    }
  };

  const handleReject = async () => {
    if (!selectedRequest) return;
    try {
      await rejectRequest(selectedRequest, rejectReason);
      setShowRejectModal(false);
      setSelectedRequest(null);
      setRejectReason('');
    } catch (err) {
      console.error('Error rejecting request:', err);
    }
  };

  const openRejectModal = (req: FuelRequest) => {
    setSelectedRequest(req);
    setRejectReason('');
    setShowRejectModal(true);
  };

  const closeRejectModal = () => {
    setShowRejectModal(false);
    setSelectedRequest(null);
    setRejectReason('');
  };

  return (
    <div className="fuel-approvals-container">
      <div className="fuel-approvals-header">
        <div>
          <h3>Pending Fuel Requests</h3>
          <p>Review and approve or reject outstanding fuel requests</p>
        </div>
        <div className="fuel-search-bar">
          <div className="fuel-search-input-wrapper">
            <input
              className="fuel-search-input"
              type="search"
              placeholder="Search plate, requester, type, or category..."
              value={searchTerm}
              onChange={event => {
                setSearchTerm(event.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
        </div>
        <span className="fuel-pending-badge">
          {allPendingRequests.length} Pending
        </span>
      </div>

      {loading ? (
        <div className="fuel-loading">Loading pending requests...</div>
      ) : allPendingRequests.length === 0 ? (
        <div className="fuel-empty-state">
          <p className="fuel-empty-icon">✓</p>
          <p className="fuel-empty-title">All caught up</p>
          <p className="fuel-empty-description">No pending fuel requests at the moment.</p>
        </div>
      ) : pendingRequests.length === 0 ? (
        <div className="fuel-empty-state">
          <p className="fuel-empty-title">No matching requests</p>
          <p className="fuel-empty-description">Try a different search term.</p>
        </div>
      ) : (
        <div className="fuel-approvals-list">
          {visibleRequests.map(r => {
            const vehicleModel = vehicleDetails.find(v => v.plate_number === r.numberPlate)?.model || 'Unknown';
            return (
              <div key={r.id} className="fuel-approval-card">
                <div className="fuel-approval-header">
                  <div>
                    <div className="fuel-approval-title">
                      <span>#{r.id}</span>
                      <span className="fuel-approval-date">{fmtDate(r.requestDate)}</span>
                    </div>
                    <div className="fuel-approval-vehicle">
                      <span>{r.numberPlate}</span>
                      <span className="fuel-approval-vehicle-model">{vehicleModel}</span>
                    </div>
                  </div>
                  <div className="fuel-approval-amount">
                    <div>{r.amount ? fmtCost(r.amount) : 'Variable'}</div>
                    <div>{r.requestType}</div>
                  </div>
                </div>

                <div className="fuel-approval-details">
                  <div><small>Requested By</small><div>{r.requestedBy}</div></div>
                  <div><small>Current Mileage</small><div>{fmt(r.currentMileage)} km</div></div>
                  <div><small>Category</small><div>{r.category}</div></div>
                  <div><small>Description</small><div>{r.description}</div></div>
                </div>

                <div className="fuel-approval-actions">
                  <button 
                    className="fuel-danger-button"
                    onClick={() => openRejectModal(r)}
                  >
                    Reject
                  </button>
                  <button 
                    className="fuel-success-button"
                    onClick={() => handleApprove(r)}
                  >
                    Approve
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ListPagination
        page={visiblePage}
        totalItems={pendingRequests.length}
        onPageChange={setCurrentPage}
        itemLabel="pending requests"
      />

      {showRejectModal && selectedRequest && (
        createPortal(<div className="fuel-modal-overlay" onClick={closeRejectModal}>
          <div className="fuel-modal fuel-modal-small" onClick={e => e.stopPropagation()}>
            <div className="fuel-modal-header">
              <div>
                <h2 className="fuel-modal-title">Reject Request</h2>
                <p className="fuel-modal-subtitle">Request #{selectedRequest.id} — {selectedRequest.numberPlate}</p>
              </div>
              <button className="fuel-modal-close" onClick={closeRejectModal}>&times;</button>
            </div>
            <div className="fuel-modal-body">
              <label className="fuel-form-label">Reason for Rejection</label>
              <textarea 
                className="fuel-form-textarea"
                placeholder="Explain why this request is being rejected…" 
                value={rejectReason} 
                onChange={e => setRejectReason(e.target.value)} 
              />
            </div>
            <div className="fuel-modal-footer">
              <button className="fuel-secondary-button" onClick={closeRejectModal}>Cancel</button>
              <button className="fuel-danger-button" onClick={handleReject}>Confirm Rejection</button>
            </div>
          </div>
        </div>, document.body)
      )}
    </div>
  );
};

export default FuelApprovalsTab;
