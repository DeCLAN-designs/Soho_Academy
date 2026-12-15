import type { DashboardRoleConfig } from '../dashboard.types'
import BusAssistantDashboardMenuItem from './BusAssistantMenuItems/Dashboard/Dashboard'
import BusAssistantAttendanceMenuItem from './BusAssistantMenuItems/Attendance/Attendance'
import BusAssistantAccidentsReportsMenuItem from './BusAssistantMenuItems/AccidentsReports/AccidentsReports'
import BusAssistantComplaintsIncidentsMenuItem from './BusAssistantMenuItems/ComplaintsIncidents/ComplaintsIncidents'
import DriverFuelMaintenanceMenuItem from '../DriverDashboard/DriverMenuItems/Fuel & Maintenance/Fuel&Maintence'
import BusAssistantProfileMenuItem from './BusAssistantMenuItems/Profile/Profile'
import MessagingView from '../shared/MessagingView'
import './BusAssistantDashboard.css'

type BusAssistantDashboardProps = {
    activeSection: string
}

const BusAssistantDashboard = ({ activeSection }: BusAssistantDashboardProps) => {
    const renderMenuItem = () => {
        switch (activeSection) {
            case 'overview':
                return <BusAssistantDashboardMenuItem />
            case 'attendance':
                return <BusAssistantAttendanceMenuItem />
            case 'fuelMaintenance':
                return <DriverFuelMaintenanceMenuItem />
            case 'accidents-reports':
                return <BusAssistantAccidentsReportsMenuItem />
            case 'complaints-incidents':
                return <BusAssistantComplaintsIncidentsMenuItem />
            case 'profile':
                return <BusAssistantProfileMenuItem />
            case 'messages':
                return <MessagingView allowedRecipients={['Transport Manager', 'School Admin', 'Driver']} />
            case 'announcements':
                return <MessagingView initialTab="announcements" allowedRecipients={['Transport Manager', 'School Admin', 'Driver']} />
            default:
                return <BusAssistantDashboardMenuItem />
        }
    }

    return (
        <div className="busAssistantDashboardSectionPanel">
            {renderMenuItem()}
        </div>
    )
}

// eslint-disable-next-line react-refresh/only-export-components
export const busAssistantDashboardConfig: DashboardRoleConfig = {
    title: 'Bus Assistant Dashboard',
    subtitle: 'Handle student boarding and safety support.',
    quickActions: ['Mark Attendance', 'Report Incident', 'Submit Complaint'],
    navigation: [
        { id: 'overview', label: 'Dashboard' },
        { id: 'attendance', label: 'Attendance' },
        { id: 'fuelMaintenance', label: 'Fuel & Maintenance' },
        { id: 'accidents-reports', label: 'Accidents and Reports' },
        { id: 'complaints-incidents', label: 'Complaints and Incidents' },
        { id: 'communication', label: 'Communication', children: [
            { id: 'messages', label: 'Messages' },
            { id: 'announcements', label: 'Announcements' },
        ] },
        { id: 'profile', label: 'Profile' },
    ],
    sections: {
        overview: {
            heading: 'Dashboard',
            description: 'Coordinate with the driver and track student flow.',
            cards: [],
        },
        attendance: {
            heading: 'Attendance',
            description: 'Mark student boarding and drop-off for your assigned trips.',
            cards: [],
        },
        fuelMaintenance: {
            heading: 'Fuel & Maintenance',
            description: 'Submit fuel and maintenance requests for your assigned vehicle.',
            cards: [],
        },
        'accidents-reports': {
            heading: 'Accidents and Reports',
            description: 'Document and report accidents and incidents.',
            cards: [],
        },
        'complaints-incidents': {
            heading: 'Complaints and Incidents',
            description: 'Handle complaints and incident reports.',
            cards: [],
        },
        profile: {
            heading: 'Profile',
            description: 'Manage your bus assistant profile and settings.',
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
    },
}

export default BusAssistantDashboard
