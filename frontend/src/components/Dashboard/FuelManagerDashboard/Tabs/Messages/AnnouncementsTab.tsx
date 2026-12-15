import MessagingView from '../../../shared/MessagingView'

const AnnouncementsTab = () => (
  <MessagingView
    initialTab="announcements"
    allowedRecipients={['Transport Manager', 'School Admin']}
  />
)

export default AnnouncementsTab
