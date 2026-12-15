import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { fuelMaintenanceApi, type FuelMaintenanceRequestRecord } from '../../../../../../lib/api'
import { formatDateInAppTimeZone, formatDateTimeInAppTimeZone } from '../../../../../../utils/dateTime'
import Loader from '../../../../../Loader/Loader'
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination'

type DashboardData = {
    pendingRequests: FuelMaintenanceRequestRecord[]
    confirmedRequests: FuelMaintenanceRequestRecord[]
    rejectedRequests: FuelMaintenanceRequestRecord[]
}

const FuelRequests = () => {
    const [dashboardData, setDashboardData] = useState<DashboardData | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [selectedRequest, setSelectedRequest] = useState<FuelMaintenanceRequestRecord | null>(null)
    const [isConfirming, setIsConfirming] = useState(false)
    const [confirmationStatus, setConfirmationStatus] = useState<'Approved' | 'Rejected'>('Approved')
    const [errorMessage, setErrorMessage] = useState('')
    const [successMessage, setSuccessMessage] = useState('')
    const [searchTerm, setSearchTerm] = useState('')
    const [currentPage, setCurrentPage] = useState(1)

    const fetchData = async () => {
        try {
            setIsLoading(true)
            setErrorMessage('')

            const fuelResponse = await fuelMaintenanceApi.getRequests()
            const requests = fuelResponse.data?.requests || []

            const dashboardInfo: DashboardData = {
                pendingRequests: requests.filter((r: FuelMaintenanceRequestRecord) => r.status === 'Pending'),
                confirmedRequests: requests.filter((r: FuelMaintenanceRequestRecord) => r.status === 'Approved'),
                rejectedRequests: requests.filter((r: FuelMaintenanceRequestRecord) => r.status === 'Rejected'),
            }

            setDashboardData(dashboardInfo)
        } catch (error) {
            setErrorMessage('Failed to load dashboard data. Please try again.')
            console.error('Dashboard data error:', error)
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        fetchData()
    }, [])

    const handleConfirmRequest = async (e: FormEvent) => {
        e.preventDefault()
        if (!selectedRequest) return

        setIsConfirming(true)
        setErrorMessage('')
        setSuccessMessage('')

        try {
            await fuelMaintenanceApi.updateRequestStatus(selectedRequest.id, {
                status: confirmationStatus,
            })

            setSuccessMessage('Request successfully processed')
            setSelectedRequest(null)
            
            // Refresh data
            fetchData()

            // Clear success message after 3 seconds
            setTimeout(() => setSuccessMessage(''), 3000)
        } catch (error) {
            setErrorMessage('Failed to process request. Please try again.')
            console.error('Confirmation error:', error)
        } finally {
            setIsConfirming(false)
        }
    }

    if (isLoading) {
        return <Loader variant="section" label="Loading fuel requests..." />
    }

    if (errorMessage && !dashboardData) {
        return (
            <div className="errorContainer">
                <p className="errorMessage">{errorMessage}</p>
                <button onClick={fetchData} className="retryButton">Retry</button>
            </div>
        )
    }

    if (!dashboardData) return null;

    const filteredPendingRequests = dashboardData.pendingRequests.filter((request) => {
        const query = searchTerm.trim().toLowerCase()
        return !query || [
            request.numberPlate,
            request.requestedBy,
            request.requestType,
            request.category,
            request.description,
            String(request.id),
        ].some((value) => value?.toLowerCase().includes(query))
    })
    const pageCount = Math.max(1, Math.ceil(filteredPendingRequests.length / LIST_PAGE_SIZE))
    const visiblePage = Math.min(currentPage, pageCount)
    const visiblePendingRequests = filteredPendingRequests.slice(
        (visiblePage - 1) * LIST_PAGE_SIZE,
        visiblePage * LIST_PAGE_SIZE
    )

    return (
        <div>
            {successMessage && <div className="successBanner">{successMessage}</div>}
            {errorMessage && dashboardData && <div className="errorBanner">{errorMessage}</div>}
                            <div className="fuelMaintenanceSection">
                    <div className="requestsList">
                        <h3>Pending Requests</h3>
                        <input
                            type="search"
                            aria-label="Search pending fuel requests"
                            placeholder="Search plate, requester, type, or category..."
                            value={searchTerm}
                            onChange={(event) => {
                                setSearchTerm(event.target.value)
                                setCurrentPage(1)
                            }}
                            style={{
                                width: '100%',
                                maxWidth: '420px',
                                padding: '0.65rem 0.75rem',
                                marginBottom: '1rem',
                                border: '1px solid #c7ccd2',
                                borderRadius: '0.5rem',
                            }}
                        />

                        {filteredPendingRequests.length === 0 ? (
                            <p className="emptyState">No pending fuel/maintenance requests</p>
                        ) : (
                            <div className="requestsTable">
                                {visiblePendingRequests.map((request) => (
                                    <div
                                        key={request.id}
                                        className={`requestCard ${
                                            selectedRequest?.id === request.id ? 'selected' : ''
                                        }`}
                                        onClick={() => setSelectedRequest(request)}
                                    >
                                        <div className="requestHeader">
                                            <strong>{request.numberPlate}</strong>
                                            <span className="requestType">{request.requestType}</span>
                                        </div>
                                        <div className="requestBody">
                                            <p>
                                                <strong>From:</strong> {request.requestedBy}
                                            </p>
                                            <p>
                                                <strong>Category:</strong> {request.category}
                                            </p>
                                            <p>
                                                <strong>Description:</strong> {request.description}
                                            </p>
                                            {request.amount && (
                                                <p>
                                                    <strong>Amount:</strong> ${request.amount.toFixed(2)}
                                                </p>
                                            )}
                                            <p className="date">
                                                {formatDateInAppTimeZone(request.requestDate)}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <ListPagination
                            page={visiblePage}
                            totalItems={filteredPendingRequests.length}
                            onPageChange={setCurrentPage}
                            itemLabel="pending requests"
                        />
                    </div>

                    {selectedRequest && (
                        <div className="confirmationPanel">
                            <h3>Confirm Request</h3>
                            <form onSubmit={handleConfirmRequest}>
                                <div className="formGroup">
                                    <label htmlFor="confirmationStatus">Decision</label>
                                    <select
                                        id="confirmationStatus"
                                        value={confirmationStatus}
                                        onChange={(e) =>
                                            setConfirmationStatus(
                                                e.target.value === 'Rejected' ? 'Rejected' : 'Approved'
                                            )
                                        }
                                        disabled={isConfirming}
                                    >
                                        <option value="Approved">Approve Request</option>
                                        <option value="Rejected">Reject Request</option>
                                    </select>
                                </div>

                                <div className="requestDetails">
                                    <h4>Request Details</h4>
                                    <p>
                                        <strong>Vehicle:</strong> {selectedRequest.numberPlate}
                                    </p>
                                    <p>
                                        <strong>Type:</strong> {selectedRequest.requestType}
                                    </p>
                                    <p>
                                        <strong>Category:</strong> {selectedRequest.category}
                                    </p>
                                    <p>
                                        <strong>Description:</strong> {selectedRequest.description}
                                    </p>
                                    {selectedRequest.amount && (
                                        <p>
                                            <strong>Amount:</strong> ${selectedRequest.amount.toFixed(2)}
                                        </p>
                                    )}
                                    <p>
                                        <strong>Mileage:</strong> {selectedRequest.currentMileage} km
                                    </p>
                                    <p>
                                        <strong>Submitted by:</strong> {selectedRequest.requestedBy}
                                    </p>
                                </div>

                                <button
                                    type="submit"
                                    disabled={isConfirming}
                                    className="submitButton"
                                >
                                    {isConfirming
                                        ? 'Processing...'
                                        : `${confirmationStatus === 'Approved' ? 'Approve' : 'Reject'} Request`}
                                </button>
                            </form>
                        </div>
                    )}

                    {dashboardData.confirmedRequests.length > 0 && (
                        <div className="confirmedRequestsList">
                            <h3>Recently Approved Requests</h3>
                            <div className="requestsTable">
                                {dashboardData.confirmedRequests.slice(0, 5).map((request) => (
                                    <div key={request.id} className="requestCard">
                                        <div className="requestHeader">
                                            <strong>{request.numberPlate}</strong>
                                            <span className="confirmed">Approved</span>
                                        </div>
                                        <div className="requestBody">
                                            <p>
                                                <strong>Approved by:</strong>{' '}
                                                {request.reviewedByName || 'Unknown'}
                                            </p>
                                            <p>
                                                <strong>Decision time:</strong>{' '}
                                                {request.decisionAt
                                                    ? formatDateTimeInAppTimeZone(request.decisionAt)
                                                    : 'N/A'}
                                            </p>
                                            <p>
                                                <strong>Category:</strong> {request.category}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

        </div>
    )
}

export default FuelRequests
