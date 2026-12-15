import { useState, useEffect } from 'react';
import { formatDateTimeInAppTimeZone } from '../../../../../../utils/dateTime';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { apiUrl } from '../../../../../../lib/api';
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination';
import './InternalMessaging.css';

interface Message {
  id: number;
  sender_id: number;
  receiver_id: number;
  subject: string;
  content: string;
  sent_at: string;
  read_at: string | null;
  status: 'Sent' | 'Read' | 'Archived';
  sender_first_name: string;
  sender_last_name: string;
  receiver_first_name: string;
  receiver_last_name: string;
  receiver_role?: string;
}

interface User {
  id: number;
  firstName: string;
  lastName: string;
  role: string;
}

const InternalMessaging = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'All' | 'Sent' | 'Read' | 'Archived'>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [showMessageModal, setShowMessageModal] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [formData, setFormData] = useState({
    receiverId: '',
    subject: '',
    content: '',
  });

  useEffect(() => {
    fetchData();
  }, [filter]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('soho_auth_token');
      
      const [messagesRes, usersRes] = await Promise.all([
        axios.get(apiUrl('/messages'), {
          headers: { Authorization: `Bearer ${token}` },
          params: filter !== 'All' ? { status: filter } : {},
        }),
        axios.get(apiUrl('/users/transport-team'), {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      
      setMessages(messagesRes.data.data.messages || []);
      setUsers(usersRes.data.data.users || []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch messages');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAsRead = async (id: number) => {
    try {
      const token = localStorage.getItem('soho_auth_token');
      await axios.patch(`${apiUrl('/messages')}/${id}/read`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to mark as read');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this message?')) return;
    
    try {
      const token = localStorage.getItem('soho_auth_token');
      await axios.delete(`${apiUrl('/messages')}/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete message');
    }
  };

  const handleSend = async () => {
    try {
      const token = localStorage.getItem('soho_auth_token');
      await axios.post(apiUrl('/messages'), {
        receiver_id: parseInt(formData.receiverId),
        subject: formData.subject,
        content: formData.content,
      }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      setShowComposeModal(false);
      setFormData({ receiverId: '', subject: '', content: '' });
      fetchData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to send message');
    }
  };

  const handleOpenMessage = (message: Message) => {
    setSelectedMessage(message);
    setShowMessageModal(true);
    if (message.status === 'Sent') {
      handleMarkAsRead(message.id);
    }
  };

  const handleCloseMessageModal = () => {
    setShowMessageModal(false);
    setSelectedMessage(null);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Sent': return '#3b82f6';
      case 'Read': return '#10b981';
      case 'Archived': return '#6b7280';
      default: return '#6b7280';
    }
  };

  const filteredMessages = messages.filter(message => {
    const query = searchTerm.trim().toLowerCase();
    return !query || [
      message.subject,
      message.content,
      message.sender_first_name,
      message.sender_last_name,
      message.receiver_first_name,
      message.receiver_last_name,
      message.status,
    ].some(value => value?.toLowerCase().includes(query));
  });
  const pageCount = Math.max(1, Math.ceil(filteredMessages.length / LIST_PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleMessages = filteredMessages.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  );

  if (loading) return <div className="loading">Loading messages...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="internal-messaging">
      <div className="header">
        <h2>Internal Messaging</h2>
        <div className="actions">
          <select 
            value={filter} 
            onChange={(e) => {
              setFilter(e.target.value as typeof filter);
              setCurrentPage(1);
            }}
            className="filter-select"
          >
            <option value="All">All Messages</option>
            <option value="Sent">Sent</option>
            <option value="Read">Read</option>
            <option value="Archived">Archived</option>
          </select>
          <button className="btn-compose" onClick={() => setShowComposeModal(true)}>
            Compose Message
          </button>
          <input
            type="search"
            className="filter-select"
            placeholder="Search messages..."
            aria-label="Search messages"
            value={searchTerm}
            onChange={event => {
              setSearchTerm(event.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      <div className="messages-list">
        {filteredMessages.length === 0 ? (
          <div className="no-data">No messages found</div>
        ) : (
          visibleMessages.map((message) => (
            <div 
              key={message.id} 
              className={`message-card ${message.status === 'Sent' ? 'unread' : ''}`}
              onClick={() => handleOpenMessage(message)}
              style={{ cursor: 'pointer' }}
            >
              <div className="message-header">
                <div className="message-info">
                  <h3>{message.subject}</h3>
                  <div className="message-direction">
                    <span className="direction-label">To: </span>
                    <span className="recipient-name">
                      {message.receiver_first_name} {message.receiver_last_name}
                    </span>
                    {message.receiver_role && (
                      <span className="recipient-role">
                        {message.receiver_role}
                      </span>
                    )}
                  </div>
                  <ListPagination
                    page={visiblePage}
                    totalItems={filteredMessages.length}
                    onPageChange={setCurrentPage}
                    itemLabel="messages"
                  />
                </div>
                <span 
                  className="status-badge"
                  style={{ backgroundColor: getStatusColor(message.status) }}
                >
                  {message.status}
                </span>
              </div>
              <div className="message-body">
                <p>{message.content.substring(0, 100)}{message.content.length > 100 ? '...' : ''}</p>
                <div className="message-meta">
                  <span>{formatDateTimeInAppTimeZone(message.sent_at)}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {showComposeModal && (
        createPortal(<div className="modal-overlay" onClick={() => setShowComposeModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Compose Message</h3>
              <button className="close-btn" onClick={() => setShowComposeModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>To *</label>
                <select
                  value={formData.receiverId}
                  onChange={(e) => setFormData({ ...formData, receiverId: e.target.value })}
                >
                  <option value="">Select Recipient</option>
                  {users.map(user => (
                    <option key={user.id} value={user.id}>
                      {user.firstName} {user.lastName} ({user.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Subject *</label>
                <input
                  type="text"
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Message *</label>
                <textarea
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  rows={5}
                />
              </div>
              <div className="modal-actions">
                <button className="btn-cancel" onClick={() => setShowComposeModal(false)}>Cancel</button>
                <button className="btn-send" onClick={handleSend}>Send</button>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}

      {showMessageModal && selectedMessage && (
        createPortal(<div className="modal-overlay" onClick={handleCloseMessageModal}>
          <div className="modal-content message-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Message Details</h3>
              <button className="close-btn" onClick={handleCloseMessageModal}>×</button>
            </div>
            <div className="modal-body message-details">
              <div className="message-recipient">
                <span className="recipient-label">To: </span>
                <span className="recipient-name">
                  {selectedMessage.receiver_first_name} {selectedMessage.receiver_last_name}
                </span>
                {selectedMessage.receiver_role && (
                  <span className="recipient-role">
                    {selectedMessage.receiver_role}
                  </span>
                )}
              </div>
              <div className="message-subject">{selectedMessage.subject}</div>
              <div className="message-content">{selectedMessage.content}</div>
              <div className="message-timestamps">
                <span>Sent: {formatDateTimeInAppTimeZone(selectedMessage.sent_at)}</span>
                {selectedMessage.read_at && (
                  <span>Read: {formatDateTimeInAppTimeZone(selectedMessage.read_at)}</span>
                )}
              </div>
              <div className="modal-actions">
                <button className="btn-delete" onClick={() => {
                  handleDelete(selectedMessage.id);
                  handleCloseMessageModal();
                }}>
                  Delete
                </button>
                <button className="btn-cancel" onClick={handleCloseMessageModal}>Close</button>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}
    </div>
  );
};

export default InternalMessaging;
