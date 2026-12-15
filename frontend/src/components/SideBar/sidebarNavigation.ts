export type NavigationItem = {
    id: string
    label: string
    children?: NavigationItem[]
}

import { transportManagerDashboardConfig } from '../Dashboard/TransportManagerDashboard/transportManagerDashboard.config'

const DEFAULT_NAVIGATION_ITEMS: NavigationItem[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'communication', label: 'Communication', children: [
        { id: 'messages', label: 'Messages' },
        { id: 'announcements', label: 'Announcements' },
    ] },
    { id: 'profile', label: 'Profile' },
    { id: 'settings', label: 'Settings' },
]

const ROLE_NAVIGATION_ITEMS: Record<string, NavigationItem[]> = {
    Parent: [
        { id: 'overview', label: 'Overview' },
        { id: 'children', label: 'Children' },
        { id: 'trips', label: 'Trips' },
        { id: 'requests', label: 'Request' },
        { id: 'alerts', label: 'Alerts' },
        { id: 'communication', label: 'Communication', children: [
            { id: 'messages', label: 'Messages' },
            { id: 'announcements', label: 'Announcements' },
        ] },
    ],
    Driver: [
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
    'Bus Assistant': [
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
    'Transport Manager': transportManagerDashboardConfig.navigation,
    'School Admin': [
        { id: 'overview', label: 'Overview' },
        { id: 'admissions', label: 'Admissions' },
        { id: 'contactChanges', label: 'Contact Changes' },
        { id: 'withdrawals', label: 'Withdrawals' },
        { id: 'masterData', label: 'Master Data' },
        { id: 'communication', label: 'Communication', children: [
            { id: 'messages', label: 'Messages' },
            { id: 'announcements', label: 'Announcements' },
        ] },
    ],
    'Fuel Manager': [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'fuel-requests', label: 'Fuel Requests' },
        { id: 'fuel-approvals', label: 'Fuel Approvals' },
        { id: 'fuel-logs', label: 'Fuel Logs' },
        { id: 'analytics', label: 'Analytics' },
        { id: 'mileage-anomalies', label: 'Mileage Anomalies' },
        { id: 'communication', label: 'Communication', children: [
            { id: 'messages', label: 'Messages' },
            { id: 'announcements', label: 'Announcements' },
        ] },
    ],
}

export const getSidebarNavigationItems = (role: string): NavigationItem[] => {
    return ROLE_NAVIGATION_ITEMS[role] || DEFAULT_NAVIGATION_ITEMS
}

export const flattenSidebarNavigationItems = (items: NavigationItem[]): NavigationItem[] => {
    return items.flatMap((item) => [item, ...(item.children ? flattenSidebarNavigationItems(item.children) : [])])
}

export const getSidebarNavigationFlatItems = (role: string): NavigationItem[] => {
    return flattenSidebarNavigationItems(getSidebarNavigationItems(role))
}
