import { useEffect, useMemo, useState } from 'react'
import { formatDateTimeInAppTimeZone, formatTimeInAppTimeZone, getTodayInAppTimeZone } from '../../../utils/dateTime'
import {
    staffApi,
    type StaffAttendanceRecord,
    type StaffAttendanceSummary,
    type StaffTripRecord,
    type UpdateStaffAttendancePayload,
} from '../../../lib/api'
import Loader from '../../Loader/Loader'
import ListPagination, { LIST_PAGE_SIZE } from './ListPagination'
import './StaffAttendancePanel.css'

type StaffAttendancePanelProps = {
    roleLabel: 'Driver' | 'Bus Assistant'
}

const formatTime = (value: string | null) => {
    if (!value) return '—'

    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return value

    return formatTimeInAppTimeZone(parsed)
}

const formatDeparture = (value: string) => {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return value

    return formatDateTimeInAppTimeZone(parsed, { weekday: 'short', hour: '2-digit', minute: '2-digit' })
}

export const StaffAttendancePanel = ({ roleLabel }: StaffAttendancePanelProps) => {
    const [trips, setTrips] = useState<StaffTripRecord[]>([])
    const [selectedTripId, setSelectedTripId] = useState<number | null>(null)
    const [attendance, setAttendance] = useState<StaffAttendanceRecord[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [currentPage, setCurrentPage] = useState(1)
    const [summary, setSummary] = useState<StaffAttendanceSummary | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isRefreshing, setIsRefreshing] = useState(false)
    const [isSavingId, setIsSavingId] = useState<number | null>(null)
    const [errorMessage, setErrorMessage] = useState('')
    const [successMessage, setSuccessMessage] = useState('')

    const selectedTrip = useMemo(
        () => trips.find((trip) => trip.id === selectedTripId) || null,
        [trips, selectedTripId]
    )

    const filteredAttendance = useMemo(() => {
        const query = searchTerm.trim().toLowerCase()
        if (!query) return attendance
        return attendance.filter((record) =>
            [
                record.student_name,
                record.admission_number,
                record.stop_name,
                record.boarding_status,
                record.dropoff_status,
            ].some((value) => value?.toLowerCase().includes(query))
        )
    }, [attendance, searchTerm])
    const pageCount = Math.max(1, Math.ceil(filteredAttendance.length / LIST_PAGE_SIZE))
    const visiblePage = Math.min(currentPage, pageCount)
    const visibleAttendance = filteredAttendance.slice(
        (visiblePage - 1) * LIST_PAGE_SIZE,
        visiblePage * LIST_PAGE_SIZE
    )

    const loadTrips = async (withLoader = true) => {
        if (withLoader) {
            setIsLoading(true)
        } else {
            setIsRefreshing(true)
        }

        setErrorMessage('')

        try {
            // Check transport availability before loading trips
            const todayStr = getTodayInAppTimeZone()
            const availRes = await fetch(`/api/transport-manager/transport/availability/${todayStr}`)
            if (availRes.ok) {
                const availJson = await availRes.json()
                if (!availJson.data || !availJson.data.transportEnabled) {
                    setTrips([])
                    setSelectedTripId(null)
                    setAttendance([])
                    setSummary(null)
                    return
                }
            }

            const response = await staffApi.getTodayOverview()
            const nextTrips = response.data?.trips || []
            setTrips(nextTrips)

            if (nextTrips.length === 0) {
                setSelectedTripId(null)
                setAttendance([])
                setSummary(null)
                return
            }

            const stillSelected = nextTrips.some((trip) => trip.id === selectedTripId)
            const nextTripId = stillSelected ? selectedTripId : nextTrips[0].id
            setSelectedTripId(nextTripId)
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : 'Failed to load today\'s trips.'
            )
        } finally {
            if (withLoader) {
                setIsLoading(false)
            } else {
                setIsRefreshing(false)
            }
        }
    }

    const loadAttendance = async (tripId: number) => {
        setErrorMessage('')

        try {
            const response = await staffApi.getTripAttendance(tripId)
            setAttendance(response.data?.attendance || [])
            setSummary(response.data?.summary || null)
        } catch (error) {
            setAttendance([])
            setSummary(null)
            setErrorMessage(
                error instanceof Error ? error.message : 'Failed to load attendance records.'
            )
        }
    }

    useEffect(() => {
        void loadTrips(true)
    }, [])

    useEffect(() => {
        if (!selectedTripId) {
            return
        }

        void loadAttendance(selectedTripId)
    }, [selectedTripId])

    const handleUpdate = async (
        record: StaffAttendanceRecord,
        payload: UpdateStaffAttendancePayload
    ) => {
        setIsSavingId(record.id)
        setErrorMessage('')
        setSuccessMessage('')

        try {
            await staffApi.updateAttendance(record.id, payload)
            setSuccessMessage(`Attendance updated for ${record.student_name}.`)
            if (selectedTripId) {
                await loadAttendance(selectedTripId)
                if (payload.boarding_status === 'Boarded' || payload.dropoff_status === 'Dropped Off') {
                    await loadTrips(false)
                }
            }
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : 'Failed to update attendance.'
            )
        } finally {
            setIsSavingId(null)
        }
    }

    if (isLoading) {
        return <Loader variant="section" label={`Loading ${roleLabel.toLowerCase()} attendance`} />
    }

    return (
        <section className="staffAttendance">
            <div className="staffAttendance__header">
                <div>
                    <h3 className="staffAttendance__title">Today&apos;s Attendance</h3>
                    <p className="staffAttendance__description">
                        Mark student pickup and drop-off for your assigned trips. Times are
                        recorded automatically when status is updated.
                    </p>
                </div>
                <button
                    type="button"
                    className="staffAttendance__refresh"
                    onClick={() => void loadTrips(false)}
                    disabled={isRefreshing}
                >
                    {isRefreshing ? 'Refreshing...' : 'Refresh'}
                </button>
            </div>

            {successMessage ? (
                <p className="staffAttendance__message staffAttendance__message--success">
                    {successMessage}
                </p>
            ) : null}

            {errorMessage ? (
                <p className="staffAttendance__message staffAttendance__message--error">
                    {errorMessage}
                </p>
            ) : null}

            {trips.length === 0 ? (
                <div className="staffAttendance__empty">
                    No trips are assigned to your account for today.
                </div>
            ) : (
                <>
                    <div className="staffAttendance__tripTabs">
                        {trips.map((trip) => (
                            <button
                                key={trip.id}
                                type="button"
                                className={
                                    selectedTripId === trip.id
                                        ? 'staffAttendance__tripTab staffAttendance__tripTab--active'
                                        : 'staffAttendance__tripTab'
                                }
                                onClick={() => {
                                    setSelectedTripId(trip.id)
                                    setSearchTerm('')
                                    setCurrentPage(1)
                                }}
                            >
                                <strong>{trip.tripType} Trip</strong>
                                <span>
                                    {trip.routeName || 'Route name unavailable'} · {formatDeparture(trip.departureTime)}
                                </span>
                            </button>
                        ))}
                    </div>

                    {selectedTrip ? (
                        <div className="staffAttendance__tripMeta">
                            <div>
                                <span className="staffAttendance__label">Route</span>
                                <strong>{selectedTrip.routeName || 'Route name unavailable'}</strong>
                            </div>
                            <div>
                                <span className="staffAttendance__label">Vehicle</span>
                                <strong>{selectedTrip.vehiclePlate}</strong>
                            </div>
                            <div>
                                <span className="staffAttendance__label">Driver / Assistant</span>
                                <strong>
                                    {selectedTrip.driverName} / {selectedTrip.assistantName}
                                </strong>
                            </div>
                            <div>
                                <span className="staffAttendance__label">Trip Status</span>
                                <strong>{selectedTrip.status}</strong>
                            </div>
                        </div>
                    ) : null}

                    {summary ? (
                        <div className="staffAttendance__stats">
                            <article>
                                <span>Students</span>
                                <strong>{summary.total}</strong>
                            </article>
                            <article>
                                <span>Boarded</span>
                                <strong>{summary.boarded}</strong>
                            </article>
                            <article>
                                <span>Dropped Off</span>
                                <strong>{summary.droppedOff}</strong>
                            </article>
                            <article>
                                <span>Pending</span>
                                <strong>{summary.pendingDropoff}</strong>
                            </article>
                        </div>
                    ) : null}

                    <div className="staffAttendance__search">
                        <label htmlFor="staff-attendance-search">Search students</label>
                        <input
                            id="staff-attendance-search"
                            type="search"
                            value={searchTerm}
                            onChange={(event) => {
                                setSearchTerm(event.target.value)
                                setCurrentPage(1)
                            }}
                            placeholder="Name, admission number, stop, or status..."
                        />
                    </div>

                    <div className="staffAttendance__tableWrap">
                        <table className="staffAttendance__table">
                            <thead>
                                <tr>
                                    <th>Student</th>
                                    <th>Stop</th>
                                    <th>Pickup Status</th>
                                    <th>Pickup Time</th>
                                    <th>Drop-off Status</th>
                                    <th>Drop-off Time</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredAttendance.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="staffAttendance__emptyCell">
                                            {attendance.length === 0
                                                ? 'No students on this trip yet.'
                                                : 'No students match your search.'}
                                        </td>
                                    </tr>
                                ) : (
                                    visibleAttendance.map((record) => (
                                        <tr key={record.id}>
                                            <td>
                                                <strong>{record.student_name}</strong>
                                                <span>{record.admission_number}</span>
                                            </td>
                                            <td>{record.stop_name}</td>
                                            <td>{record.boarding_status}</td>
                                            <td>{formatTime(record.boarded_at)}</td>
                                            <td>{record.dropoff_status}</td>
                                            <td>{formatTime(record.dropped_off_at)}</td>
                                            <td>
                                                <div className="staffAttendance__actions">
                                                    <button
                                                        type="button"
                                                        disabled={isSavingId === record.id}
                                                        onClick={() =>
                                                            void handleUpdate(record, {
                                                                boarding_status: 'Boarded',
                                                            })
                                                        }
                                                    >
                                                        Mark Boarded
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isSavingId === record.id}
                                                        onClick={() =>
                                                            void handleUpdate(record, {
                                                                dropoff_status: 'Dropped Off',
                                                            })
                                                        }
                                                    >
                                                        Mark Dropped Off
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isSavingId === record.id}
                                                        onClick={() =>
                                                            void handleUpdate(record, {
                                                                boarding_status: 'Absent',
                                                                dropoff_status: 'Not Dropped',
                                                            })
                                                        }
                                                    >
                                                        Mark Absent
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <ListPagination
                        page={visiblePage}
                        totalItems={filteredAttendance.length}
                        onPageChange={setCurrentPage}
                        itemLabel="students"
                    />
                </>
            )}
        </section>
    )
}

export default StaffAttendancePanel
