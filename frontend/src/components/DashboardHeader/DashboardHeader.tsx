import './DashboardHeader.css'

type DashboardHeaderProps = {
    role: string
    welcomeMessage: string
    title: string
    subtitle: string
    quickActions: string[]
    userName: string
    profilePhotoUrl: string | null
    isMobileMenuOpen: boolean
    onToggleMobileMenu: () => void
}

const getInitials = (userName: string) => {
    const initials = String(userName || '')
        .trim()
        .split(/\s+/)
        .slice(0, 2)    
        .map((namePart) => namePart.charAt(0).toUpperCase())
        .filter(Boolean)
        .join('')

    return initials || 'SU'
}

const DashboardHeader = ({
    role,
    welcomeMessage,
    title,
    subtitle,
    quickActions,
    userName,
    profilePhotoUrl,
    isMobileMenuOpen,
    onToggleMobileMenu,
}: DashboardHeaderProps) => {
    return (
        <div className="dashboardHeader">
            <div className="dashboardHeader__main">
                <button
                    type="button"
                    className="dashboardHeader__menuButton"
                    onClick={onToggleMobileMenu}
                    aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                    aria-expanded={isMobileMenuOpen}
                    aria-controls="mobile-sidebar"
                >
                    <span className={`hamburger ${isMobileMenuOpen ? 'open' : ''}`} aria-hidden="true">
                        <span></span>
                        <span></span>
                        <span></span>
                    </span>
                </button>

                <div className="dashboardHeader__intro">
                    <p className="dashboardHeader__welcome">{welcomeMessage}</p>
                    <h1 className="dashboardHeader__title">{title}</h1>
                    {subtitle ? <p className="dashboardHeader__subtitle">{subtitle}</p> : null}
                </div>

                <div className="dashboardHeader__profileCard">
                    <div
                        className="dashboardHeader__avatar"
                        role="img"
                        aria-label={`${userName || 'Soho User'}, ${role || 'Unknown role'}`}
                    >
                        {profilePhotoUrl ? (
                            <img src={profilePhotoUrl} alt="" />
                        ) : (
                            <span>{getInitials(userName)}</span>
                        )}
                    </div>

                    <div className="dashboardHeader__profileCopy">
                        <p className="dashboardHeader__name">{userName || 'Soho User'}</p>
                        <p className="dashboardHeader__role">{role || 'Unknown role'}</p>
                    </div>
                </div>
            </div>

            {quickActions.length > 0 ? (
                <ul className="dashboardHeader__chips" aria-label="Quick actions">
                    {quickActions.map((action) => (
                        <li key={action} className="dashboardHeader__chip">
                            {action}
                        </li>
                    ))}
                </ul>
            ) : null}
        </div>
    )
}

export default DashboardHeader