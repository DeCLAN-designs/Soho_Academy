import { useCallback, useEffect, useState } from 'react'
import { staffApi, type StaffAttendanceRecord, type StaffTodayOverview } from '../../../lib/api'
import { formatDateTimeInAppTimeZone, formatTimeInAppTimeZone } from '../../../utils/dateTime'
import { getTripWaveForGrade, getTripWaveGradeLabel, getTripWavePickupLabel } from '../../../utils/tripWaves'
import Loader from '../../Loader/Loader'
import './StaffTripOverview.css'

type StaffTripOverviewProps = {
    roleLabel: 'Driver' | 'Bus Assistant'
}

const StaffTripOverview = ({ roleLabel }: StaffTripOverviewProps) => {
    const [overview, setOverview] = useState<StaffTodayOverview | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [errorMessage, setErrorMessage] = useState('')
    const [selectedSession, setSelectedSession] = useState<'Morning' | 'Evening'>('Morning')
    const [selectedWave, setSelectedWave] = useState<number | 'All'>('All')
    const [showAllStudents, setShowAllStudents] = useState(false)
    const [rosters, setRosters] = useState<Record<number, StaffAttendanceRecord[]>>({})
    const [loadingRosters, setLoadingRosters] = useState(false)
    const [rosterError, setRosterError] = useState('')
    const [updatingTripId, setUpdatingTripId] = useState<number | null>(null)
    const [tripActionMessage, setTripActionMessage] = useState('')

    const getWaveLabel = (tripType: 'Morning' | 'Evening', tripWave: number) =>
        getTripWaveGradeLabel(tripType, tripWave)

    const visibleTrips = (overview?.trips || []).filter((trip) =>
        trip.tripType === selectedSession && (selectedWave === 'All' || trip.tripWave === selectedWave)
    )

    const loadVisibleRosters = async () => {
        if (!overview || loadingRosters) return
        setLoadingRosters(true)
        setRosterError('')
        try {
            const tripsToLoad = visibleTrips
            const results = await Promise.all(tripsToLoad.map(async (trip) => {
                const response = await staffApi.getTripAttendance(trip.id)
                return [trip.id, response.data.attendance || []] as const
            }))
            const rosterUpdates: Record<number, StaffAttendanceRecord[]> = {}
            results.forEach(([tripId, attendance]) => {
                rosterUpdates[tripId] = attendance
            })
            setRosters((current) => ({ ...current, ...rosterUpdates }))
            setShowAllStudents(true)
        } catch (error) {
            setRosterError(error instanceof Error ? error.message : 'Unable to load trip students.')
        } finally {
            setLoadingRosters(false)
        }
    }

    const loadOverview = useCallback(async (showLoader = false) => {
        if (showLoader) setIsLoading(true)
        try {
            const response = await staffApi.getTodayOverview()
            setOverview(response.data || null)
            setErrorMessage('')
        } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to load today\'s trips.')
        } finally {
            setIsLoading(false)
        }
    }, [])

    useEffect(() => {
        void loadOverview(true)
        const refresh = window.setInterval(() => void loadOverview(), 30000)
        return () => window.clearInterval(refresh)
    }, [loadOverview])

    const markTripReturned = async (tripId: number) => {
        setUpdatingTripId(tripId)
        setTripActionMessage('')
        try {
            await staffApi.updateTripStatus(tripId, 'Returned')
            setTripActionMessage('Trip marked complete. The transport manager will see the update shortly.')
            await loadOverview()
        } catch (error) {
            setTripActionMessage(error instanceof Error ? error.message : 'Could not mark the trip complete.')
        } finally {
            setUpdatingTripId(null)
        }
    }

    if (isLoading) {
        return <Loader variant="inline" label={`Loading ${roleLabel.toLowerCase()} trips`} />
    }

    if (errorMessage) {
        return <p className="staffTripOverview__error">{errorMessage}</p>
    }

    if (!overview || overview.trips.length === 0) {
        return (
            <div className="staffTripOverview staffTripOverview--empty">
                <h4>Today&apos;s Trips</h4>
                <p>No trips assigned to your account today.</p>
            </div>
        )
    }

    const sessionTrips = overview.trips.filter((trip) => trip.tripType === selectedSession)
    const waveOptions = [1, 2, 3].map((wave) => ({
        wave,
        label: `${getWaveLabel(selectedSession, wave)} · ${getTripWavePickupLabel(selectedSession, wave)}`,
    }))

    return (
        <div className="staffTripOverview">
            <div className="staffTripOverview__header">
                <h4>Today&apos;s Trips</h4>
                <span>{overview.summary.tripCount} scheduled</span>
            </div>
            {tripActionMessage && <p className="staffTripOverview__tripMessage" role="status">{tripActionMessage}</p>}

            <div className="staffTripOverview__stats">
                <article>
                    <span>Students</span>
                    <strong>{overview.summary.totalStudents}</strong>
                </article>
                <article>
                    <span>Boarded</span>
                    <strong>{overview.summary.boarded}</strong>
                </article>
                <article>
                    <span>Dropped Off</span>
                    <strong>{overview.summary.droppedOff}</strong>
                </article>
                <article>
                    <span>Pending</span>
                    <strong>{overview.summary.pendingDropoff}</strong>
                </article>
            </div>

            <div className="staffTripOverview__waveControls" aria-label="Filter trips by session and wave">
                {(['Morning', 'Evening'] as const).map((session) => (
                    <button
                        key={session}
                        type="button"
                        className={`staffTripOverview__filter${selectedSession === session && selectedWave === 'All' ? ' is-active' : ''}`}
                        onClick={() => {
                            setSelectedSession(session)
                            setSelectedWave('All')
                            setShowAllStudents(false)
                        }}
                    >
                        All {session} · {overview.trips.filter((trip) => trip.tripType === session).length}
                    </button>
                ))}
                {waveOptions.map(({ wave, label }) => (
                    <button
                        key={`${selectedSession}-${wave}`}
                        type="button"
                        className={`staffTripOverview__filter${selectedWave === wave ? ' is-active' : ''}`}
                        onClick={() => {
                            setSelectedWave(wave)
                            setShowAllStudents(false)
                        }}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {visibleTrips.length > 0 && (
                <button
                    type="button"
                    className="staffTripOverview__showAll"
                    onClick={() => showAllStudents ? setShowAllStudents(false) : void loadVisibleRosters()}
                    disabled={loadingRosters}
                >
                    {loadingRosters
                        ? 'Loading students…'
                        : showAllStudents
                            ? 'Hide student names'
                            : selectedWave === 'All'
                                ? `Show all ${selectedSession.toLowerCase()} students`
                                : `Show ${getWaveLabel(selectedSession, selectedWave)} students`}
                </button>
            )}
            {rosterError && <p className="staffTripOverview__error">{rosterError}</p>}

            <ul className="staffTripOverview__list">
                {visibleTrips.map((trip) => (
                    <li key={trip.id}>
                        <strong>
                            {trip.tripType} · {trip.routeCode} - {trip.routeName}
                        </strong>
                        <span className={['Returned', 'Completed'].includes(trip.status) ? 'staffTripOverview__completed' : undefined}>
                            {trip.vehiclePlate} · {['Returned', 'Completed'].includes(trip.status) ? 'Completed' : trip.status}
                        </span>
                        {trip.actualReturnTime && <span className="staffTripOverview__returnTime">Completed {formatDateTimeInAppTimeZone(trip.actualReturnTime)}</span>}
                        {['In Progress', 'Delayed'].includes(trip.status) && (
                            <button type="button" className="staffTripOverview__completeButton" disabled={updatingTripId === trip.id} onClick={() => void markTripReturned(trip.id)}>
                                {updatingTripId === trip.id ? 'Updating…' : 'Mark trip completed'}
                            </button>
                        )}
                        <span className="staffTripOverview__wave">
                            Wave {trip.tripWave} · {getWaveLabel(trip.tripType, trip.tripWave)} · Pickup {formatTimeInAppTimeZone(trip.departureTime)}
                        </span>
                        {showAllStudents && rosters[trip.id] && (
                            <div className="staffTripOverview__roster">
                                <strong>{rosters[trip.id].length} assigned students</strong>
                                {rosters[trip.id].length === 0 ? (
                                    <span>No students are assigned to this trip.</span>
                                ) : (
                                    <ul>
                                        {rosters[trip.id].map((student) => (
                                            <li key={student.id}>
                                                {student.student_name} <span>{student.grade}{student.stream ? ` · ${student.stream}` : ''}</span>
                                                {getTripWaveForGrade(student.grade, trip.tripType) !== trip.tripWave && (
                                                    <em className="staffTripOverview__mismatch">Grade does not match this wave</em>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            {visibleTrips.length === 0 && <p className="staffTripOverview__empty">No {selectedSession.toLowerCase()} trips are assigned today.</p>}
        </div>
    )
}

export default StaffTripOverview
