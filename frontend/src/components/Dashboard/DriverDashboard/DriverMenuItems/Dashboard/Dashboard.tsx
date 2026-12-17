import { useEffect, useState } from 'react'
import {
    formatDateInAppTimeZone,
    formatDateTimeInAppTimeZone,
    getTodayInAppTimeZone,
    parseApiDateTime,
} from '../../../../../utils/dateTime'
import {
    authApi,
    driverComplianceDocumentApi,
    driverComplaintApi,
    driverIncidentApi,
    fuelMaintenanceApi,
    type AuthenticatedUserRecord,
    type DriverComplianceDocumentRecord,
    type DriverComplaintReportRecord,
    type DriverIncidentReportRecord,
    type FuelMaintenanceRequestRecord,
} from '../../../../../lib/api'
import { useAuth } from '../../../../../contexts/AuthContext'
import Loader from '../../../../Loader/Loader'
import StaffTripOverview from '../../../shared/StaffTripOverview'
import './Dashboard.css'

type DashboardActivityItem = {
    id: string
    kind: 'Fuel' | 'Incident' | 'Complaint'
    title: string
    summary: string
    numberPlate: string
    dateLabel: string
    sortValue: number
}

type DriverDashboardStats = {
    fuelCount: number
    incidentCount: number
    complaintCount: number
    totalReports: number
    weeklyReports: number
}

const formatDate = (value: string) => {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return formatDateInAppTimeZone(date)
}

const formatDateTime = (dateValue: string, timeValue?: string) => {
    const trimmedTime = timeValue ? timeValue.slice(0, 5) : ''
    return [formatDate(dateValue), trimmedTime].filter(Boolean).join(' at ')
}

const formatTimestamp = (value: string) => {
    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return value
    }

    return formatDateTimeInAppTimeZone(date)
}

const createSortValue = (dateValue: string, timeValue?: string, fallback?: string) => {
    const normalizedTime = timeValue ? `${timeValue.slice(0, 5)}:00` : '00:00:00'
    const combinedValue = `${dateValue}T${normalizedTime}`
    const parsedValue = new Date(combinedValue)

    if (!Number.isNaN(parsedValue.getTime())) {
        return parsedValue.getTime()
    }

    const fallbackValue = fallback ? new Date(fallback) : null
    return fallbackValue && !Number.isNaN(fallbackValue.getTime()) ? fallbackValue.getTime() : 0
}

const trimText = (value: string, maxLength = 120) => {
    const normalized = String(value || '').trim()

    if (normalized.length <= maxLength) {
        return normalized
    }

    return `${normalized.slice(0, maxLength - 1).trimEnd()}...`
}

const mapFuelRequest = (request: FuelMaintenanceRequestRecord): DashboardActivityItem => ({
    id: `fuel-${request.id}`,
    kind: 'Fuel',
    title: `${request.requestType} request`,
    summary: trimText(request.description),
    numberPlate: request.numberPlate,
    dateLabel: formatDateTime(request.requestDate, request.requestTime),
    sortValue: createSortValue(request.requestDate, request.requestTime, request.createdAt),
})

const mapIncidentReport = (report: DriverIncidentReportRecord): DashboardActivityItem => ({
    id: `incident-${report.id}`,
    kind: 'Incident',
    title: report.pointOfIncident || 'Incident report',
    summary: trimText(report.description),
    numberPlate: report.numberPlate,
    dateLabel: formatDateTime(report.incidentDate, report.incidentTime),
    sortValue: createSortValue(report.incidentDate, report.incidentTime, report.createdAt),
})

const mapComplaintReport = (report: DriverComplaintReportRecord): DashboardActivityItem => ({
    id: `complaint-${report.id}`,
    kind: 'Complaint',
    title: `${report.complaintType} complaint`,
    summary: trimText(report.details),
    numberPlate: report.numberPlate,
    dateLabel: formatTimestamp(report.createdAt),
    sortValue: new Date(report.createdAt).getTime(),
})

const isWithinLastSevenDays = (sortValue: number) => {
    if (!sortValue) {
        return false
    }

    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    return sortValue >= sevenDaysAgo
}

const getDaysUntilExpiry = (value: string) => {
    const expiryDate = parseApiDateTime(value)
    if (Number.isNaN(expiryDate.getTime())) return null

    const expiryDay = getTodayInAppTimeZone(expiryDate)
    const today = getTodayInAppTimeZone()
    const toDayNumber = (day: string) => {
        const [year, month, date] = day.split('-').map(Number)
        return Date.UTC(year, month - 1, date) / (24 * 60 * 60 * 1000)
    }

    return toDayNumber(expiryDay) - toDayNumber(today)
}

const sortActivityItems = (items: DashboardActivityItem[]) => {
    return [...items].sort((left, right) => right.sortValue - left.sortValue)
}

const DriverDashboardMenuItem = () => {
    const { user } = useAuth()
    const [profile, setProfile] = useState<AuthenticatedUserRecord | null>(null)
    const [stats, setStats] = useState<DriverDashboardStats>({
        fuelCount: 0,
        incidentCount: 0,
        complaintCount: 0,
        totalReports: 0,
        weeklyReports: 0,
    })
    const [recentActivity, setRecentActivity] = useState<DashboardActivityItem[]>([])
    const [latestIncident, setLatestIncident] = useState<DashboardActivityItem | null>(null)
    const [latestComplaint, setLatestComplaint] = useState<DashboardActivityItem | null>(null)
    const [expiryAlerts, setExpiryAlerts] = useState<Array<DriverComplianceDocumentRecord & {
        daysRemaining: number
        urgency: 'warning' | 'upcoming'
    }>>([])
    const [lastUpdated, setLastUpdated] = useState('')
    const [isLoading, setIsLoading] = useState(true)
    const [isRefreshing, setIsRefreshing] = useState(false)
    const [errorMessage, setErrorMessage] = useState('')

    const fallbackProfile: AuthenticatedUserRecord = {
        id: 0,
        email: '',
        firstName: user?.firstName || '',
        lastName: user?.lastName || '',
        phoneNumber: '',
        role: user?.role || '',
        numberPlate: user?.numberPlate || null,
        profilePhotoUrl: user?.profilePhotoUrl || null,
        mustChangePassword: user?.mustChangePassword || false,
    }

    const loadDashboard = async (withLoader = true) => {
        if (withLoader) {
            setIsLoading(true)
        } else {
            setIsRefreshing(true)
        }

        setErrorMessage('')

        const results = await Promise.allSettled([
            authApi.me(),
            fuelMaintenanceApi.getRequests(),
            driverIncidentApi.getReports(),
            driverComplaintApi.getReports(),
            driverComplianceDocumentApi.getDocuments(),
        ])

        const nextProfile =
            results[0].status === 'fulfilled' ? results[0].value.data || fallbackProfile : fallbackProfile
        const fuelRequests =
            results[1].status === 'fulfilled' ? results[1].value.data?.requests || [] : []
        const incidentReports =
            results[2].status === 'fulfilled' ? results[2].value.data?.reports || [] : []
        const complaintReports =
            results[3].status === 'fulfilled' ? results[3].value.data?.reports || [] : []
        const documents = results[4].status === 'fulfilled'
            ? results[4].value.data?.documents || []
            : []
        const nextExpiryAlerts = documents.flatMap((document) => {
            const daysRemaining = getDaysUntilExpiry(document.validToDate)
            if (daysRemaining === null || daysRemaining < 0 || daysRemaining > 30) return []
            return [{
                ...document,
                daysRemaining,
                urgency: daysRemaining <= 15 ? 'warning' as const : 'upcoming' as const,
            }]
        })

        const failedRequests = results.filter((result) => result.status === 'rejected')

        if (failedRequests.length === results.length) {
            setErrorMessage('Failed to load the driver dashboard.')
        } else if (failedRequests.length > 0) {
            setErrorMessage('Some dashboard data could not be loaded.')
        }

        const fuelActivity = fuelRequests.map(mapFuelRequest)
        const incidentActivity = sortActivityItems(incidentReports.map(mapIncidentReport))
        const complaintActivity = sortActivityItems(complaintReports.map(mapComplaintReport))
        const combinedActivity = sortActivityItems([
            ...fuelActivity,
            ...incidentActivity,
            ...complaintActivity,
        ])

        setProfile(nextProfile)
        setRecentActivity(combinedActivity.slice(0, 5))
        setLatestIncident(incidentActivity[0] || null)
        setLatestComplaint(complaintActivity[0] || null)
        setExpiryAlerts(nextExpiryAlerts)
        setStats({
            fuelCount: fuelRequests.length,
            incidentCount: incidentReports.length,
            complaintCount: complaintReports.length,
            totalReports: combinedActivity.length,
            weeklyReports: combinedActivity.filter((item) => isWithinLastSevenDays(item.sortValue)).length,
        })
        setLastUpdated(formatDateTimeInAppTimeZone(new Date()))

        if (withLoader) {
            setIsLoading(false)
        } else {
            setIsRefreshing(false)
        }
    }

    useEffect(() => {
        void loadDashboard(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const activeProfile = profile || fallbackProfile
    const fullName = [activeProfile.firstName, activeProfile.lastName].filter(Boolean).join(' ').trim()

    if (isLoading) {
        return <Loader variant="section" label="Loading driver dashboard" />
    }

    return (
        <section className="driverMenuDashboard">
            <div className="driverMenuDashboard__header">
                <div>
                    <h3 className="driverMenuDashboard__title">
                        {fullName ? `${fullName}'s Dashboard` : 'Driver Dashboard'}
                    </h3>
                    <p className="driverMenuDashboard__description">
                        Track today&apos;s trips, student attendance, fuel requests, incidents,
                        and complaints from one place.
                    </p>
                </div>

                <button
                    type="button"
                    className="driverMenuDashboard__ghostButton"
                    onClick={() => void loadDashboard(false)}
                    disabled={isRefreshing}
                >
                    {isRefreshing ? 'Refreshing...' : 'Refresh'}
                </button>
            </div>

            {errorMessage ? (
                <p className="driverMenuDashboard__status driverMenuDashboard__status--error">
                    {errorMessage}
                </p>
            ) : null}

            <div className="driverMenuDashboard__stats">
                <article className="driverMenuDashboard__statCard">
                    <span>Fuel Requests</span>
                    <strong>{stats.fuelCount}</strong>
                </article>

                <article className="driverMenuDashboard__statCard">
                    <span>Incident Reports</span>
                    <strong>{stats.incidentCount}</strong>
                </article>

                <article className="driverMenuDashboard__statCard">
                    <span>Complaint Reports</span>
                    <strong>{stats.complaintCount}</strong>
                </article>

                <article className="driverMenuDashboard__statCard">
                    <span>This Week</span>
                    <strong>{stats.weeklyReports}</strong>
                </article>
            </div>

            <section className="driverMenuDashboard__renewalPanel" aria-label="Document renewal status">
                <div className="driverMenuDashboard__renewalHeader">
                    <div>
                        <h4>Document renewal status</h4>
                        <p>Documents expiring within the next 30 days.</p>
                    </div>
                    <span>{expiryAlerts.filter((document) => document.urgency === 'warning').length} urgent</span>
                </div>

                {expiryAlerts.length > 0 ? (
                    <ul className="driverMenuDashboard__renewalList">
                        {expiryAlerts.map((document) => (
                            <li
                                key={document.id}
                                className={document.urgency === 'warning' ? 'driverMenuDashboard__renewalItem--warning' : ''}
                            >
                                <div>
                                    <strong>{document.documentType}</strong>
                                    <span>{document.relatedTo} · {document.fileName}</span>
                                </div>
                                <div className="driverMenuDashboard__renewalExpiry">
                                    <span>Expires {formatDateInAppTimeZone(document.validToDate)}</span>
                                    <strong>
                                        {document.daysRemaining === 0
                                            ? 'Expires today'
                                            : document.daysRemaining === 1
                                              ? 'Expires tomorrow'
                                              : `${document.daysRemaining} days remaining`}
                                    </strong>
                                </div>
                                <span className={document.urgency === 'warning'
                                    ? 'driverMenuDashboard__renewalBadge driverMenuDashboard__renewalBadge--warning'
                                    : 'driverMenuDashboard__renewalBadge'}
                                >
                                    {document.urgency === 'warning' ? 'Renew now' : 'Renew soon'}
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="driverMenuDashboard__renewalEmpty">No documents are due to expire in the next 30 days.</p>
                )}
            </section>

            <div className="driverMenuDashboard__content">
                <section className="driverMenuDashboard__panel driverMenuDashboard__panel--wide">
                    <StaffTripOverview roleLabel="Driver" />
                </section>

                <section className="driverMenuDashboard__panel">
                    <div className="driverMenuDashboard__panelHeader">
                        <h4>Recent Activity</h4>
                        <span>{stats.totalReports} total records</span>
                    </div>

                    {recentActivity.length === 0 ? (
                        <p className="driverMenuDashboard__emptyText">
                            No driver activity has been recorded yet.
                        </p>
                    ) : (
                        <ul className="driverMenuDashboard__activityList">
                            {recentActivity.map((activity) => (
                                <li key={activity.id} className="driverMenuDashboard__activityItem">
                                    <div className="driverMenuDashboard__activityTop">
                                        <div>
                                            <strong>{activity.title}</strong>
                                            <span>{activity.dateLabel}</span>
                                        </div>

                                        <div className="driverMenuDashboard__badges">
                                            <span className="driverMenuDashboard__kindBadge">
                                                {activity.kind}
                                            </span>
                                            <span className="driverMenuDashboard__plateBadge">
                                                {activity.numberPlate}
                                            </span>
                                        </div>
                                    </div>

                                    <p>{activity.summary}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section className="driverMenuDashboard__panel">
                    <div className="driverMenuDashboard__panelHeader">
                        <h4>Driver Snapshot</h4>
                        <span>{lastUpdated ? `Updated ${lastUpdated}` : 'Live account summary'}</span>
                    </div>

                    <div className="driverMenuDashboard__summaryGrid">
                        <article className="driverMenuDashboard__summaryBubble driverMenuDashboard__summaryBubble--incident">
                            <div className="driverMenuDashboard__summaryTop">
                                <h5>Incidents & Accidents</h5>
                                <span>{stats.incidentCount}</span>
                            </div>

                            {latestIncident ? (
                                <>
                                    <strong>{latestIncident.title}</strong>
                                    <small>{latestIncident.dateLabel}</small>
                                    <p>{latestIncident.summary}</p>
                                </>
                            ) : (
                                <p>No incident or accident report has been submitted yet.</p>
                            )}
                        </article>

                        <article className="driverMenuDashboard__summaryBubble driverMenuDashboard__summaryBubble--complaint">
                            <div className="driverMenuDashboard__summaryTop">
                                <h5>Complaints</h5>
                                <span>{stats.complaintCount}</span>
                            </div>

                            {latestComplaint ? (
                                <>
                                    <strong>{latestComplaint.title}</strong>
                                    <small>{latestComplaint.dateLabel}</small>
                                    <p>{latestComplaint.summary}</p>
                                </>
                            ) : (
                                <p>No complaint report has been submitted yet.</p>
                            )}
                        </article>
                    </div>
                </section>
            </div>
        </section>
    )
}

export default DriverDashboardMenuItem
