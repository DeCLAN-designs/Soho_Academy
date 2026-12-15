import type { DashboardRoleConfig } from '../dashboard.types'
import DriverAttendanceMenuItem from './DriverMenuItems/Attendance/Attendance'
import DriverCompliantsReportsMenuItem from './DriverMenuItems/Compliants&Reports/Compliants&Reports'
import DriverComplianceDocumentsUploadsMenuItem from './DriverMenuItems/ComplianceDocumentsUploads/ComplianceDocumentsUploads'
import DriverDashboardMenuItem from './DriverMenuItems/Dashboard/Dashboard'
import DriverFuelMaintenanceMenuItem from './DriverMenuItems/Fuel & Maintenance/Fuel&Maintence'
import DriverIncidentsAndAccidentsMenuItem from './DriverMenuItems/IncidentsAndAccidents/IncidentsAndAccidents'
import DriverMyActivityMenuItem from './DriverMenuItems/MyActivity/MyActivity'
import MessagingView from '../shared/MessagingView'
import DriverProfileMenuItem from './DriverMenuItems/Profile/Profile'
import './DriverDashboard.css'

type DriverDashboardProps = {
    activeSection: string
}

// eslint-disable-next-line react-refresh/only-export-components
export const driverDashboardConfig: DashboardRoleConfig = {
    title: 'Driver Dashboard',
    subtitle: 'Run assigned routes, attendance, compliance, and incidents.',
    quickActions: ['Mark Attendance', 'Fuel Request', 'Report Incident'],
    navigation: [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'attendance', label: 'Attendance' },
        { id: 'fuelMaintenance', label: 'Fuel & Maintenance' },
        { id: 'complianceDocuments', label: 'Compliance Documents' },
        { id: 'incidents', label: 'Incidents & Accidents' },
        { id: 'compliantsReports', label: 'Compliants & Reports' },
        { id: 'myActivity', label: 'My Activity' },
        { id: 'communication', label: 'Communication', children: [
            { id: 'messages', label: 'Messages' },
            { id: 'announcements', label: 'Announcements' },
        ] },
        { id: 'profile', label: 'Profile' },
    ],
    sections: {
        dashboard: {
            heading: 'Driver Dashboard',
            description: 'Track today\'s trips, attendance, fuel, compliance, and safety reports.',
            cards: [],
        },
        attendance: {
            heading: 'Attendance',
            description: 'Mark student pickup and drop-off for your assigned trips.',
            cards: [],
        },
        fuelMaintenance: {
            heading: 'Fuel & Maintenance',
            description: 'Monitor fuel usage and bus service readiness.',
            cards: [],
        },
        complianceDocuments: {
            heading: 'Compliance Documents',
            description: 'Upload scanned driver compliance documents and track expiry reminders.',
            cards: [],
        },
        incidents: {
            heading: 'Incidents & Accidents',
            description: 'Capture transport incidents with required safety details.',
            cards: [],
        },
        compliantsReports: {
            heading: 'Compliants & Reports',
            description: 'Review compliants tasks and route reporting summaries.',
            cards: [],
        },
        myActivity: {
            heading: 'My Activity',
            description: 'Review your latest driver records and reporting history.',
            cards: [],
        },
        messages: {
            heading: 'Messages',
            description: 'Message the transport team and review your conversations.',
            cards: [],
        },
        announcements: {
            heading: 'Announcements',
            description: 'Read announcements relevant to your transport role.',
            cards: [],
        },
        profile: {
            heading: 'Profile',
            description: 'Review your current account and assigned vehicle details.',
            cards: [],
        },
    },
}

const DriverDashboard = ({ activeSection }: DriverDashboardProps) => {
    const defaultSection = driverDashboardConfig.navigation[0].id
    const section = driverDashboardConfig.sections[activeSection] || driverDashboardConfig.sections[defaultSection]
    const sectionId = driverDashboardConfig.sections[activeSection] ? activeSection : defaultSection

    const getSectionWidget = () => {
        switch (sectionId) {
            case 'dashboard':
                return <DriverDashboardMenuItem />
            case 'attendance':
                return <DriverAttendanceMenuItem />
            case 'fuelMaintenance':
                return <DriverFuelMaintenanceMenuItem />
            case 'complianceDocuments':
                return <DriverComplianceDocumentsUploadsMenuItem />
            case 'incidents':
                return <DriverIncidentsAndAccidentsMenuItem />
            case 'compliantsReports':
                return <DriverCompliantsReportsMenuItem />
            case 'myActivity':
                return <DriverMyActivityMenuItem />
            case 'messages':
                return <MessagingView allowedRecipients={['Transport Manager', 'School Admin', 'Bus Assistant']} />
            case 'announcements':
                return <MessagingView initialTab="announcements" allowedRecipients={['Transport Manager', 'School Admin', 'Bus Assistant']} />
            case 'profile':
                return <DriverProfileMenuItem />
            default:
                return null
        }
    }

    const sectionWidget = getSectionWidget()

    return (
        <>
            {sectionWidget ? <div className="driverDashboardSectionPanel">{sectionWidget}</div> : null}

            {section.cards.length > 0 ? (
                <div className="dashboardCards">
                    {section.cards.map((card) => (
                        <article key={card} className="dashboardCard">
                            <p>{card}</p>
                        </article>
                    ))}
                </div>
            ) : null}
        </>
    )
}

export default DriverDashboard
