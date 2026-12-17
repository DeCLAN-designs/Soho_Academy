import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { API_BASE_URL } from '../../../../../../lib/api';
import './EmergencyManagement.css';

interface EmergencyContact {
  id?: number;
  name: string;
  role: string;
  phone: string;
  email: string;
  priority: 'High' | 'Medium' | 'Low';
}

interface EmergencyProtocol {
  id?: number;
  title: string;
  description: string;
  type: 'Medical' | 'Accident' | 'Breakdown' | 'Weather' | 'Security';
}

const EmergencyManagement = () => {
  const [activeTab, setActiveTab] = useState<'contacts' | 'protocols'>('contacts');
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [protocols, setProtocols] = useState<EmergencyProtocol[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showContactModal, setShowContactModal] = useState(false);
  const [showProtocolModal, setShowProtocolModal] = useState(false);
  const [editingContact, setEditingContact] = useState<EmergencyContact | null>(null);
  const [editingProtocol, setEditingProtocol] = useState<EmergencyProtocol | null>(null);

  const [contactForm, setContactForm] = useState<EmergencyContact>({
    name: '',
    role: '',
    phone: '',
    email: '',
    priority: 'Medium',
  });

  const [protocolForm, setProtocolForm] = useState<EmergencyProtocol>({
    title: '',
    description: '',
    type: 'Medical',
  });

  useEffect(() => {
    fetchEmergencyData();
  }, []);

  const fetchEmergencyData = async () => {
    try {
      setLoading(true);
      setError('');
      const token = localStorage.getItem('soho_auth_token');
      const response = await axios.get(`${API_BASE_URL}/transport-manager/emergency-management`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setContacts(response.data.data.contacts || []);
      setProtocols(response.data.data.protocols || []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch emergency data');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveContact = async () => {
    try {
      const token = localStorage.getItem('soho_auth_token');
      const url = `${API_BASE_URL}/transport-manager/emergency-management/contacts`;
      const config = { headers: { Authorization: `Bearer ${token}` } };
      if (editingContact?.id) {
        await axios.patch(`${url}/${editingContact.id}`, contactForm, config);
      } else {
        await axios.post(url, contactForm, config);
      }
      setShowContactModal(false);
      setEditingContact(null);
      setContactForm({ name: '', role: '', phone: '', email: '', priority: 'Medium' });
      await fetchEmergencyData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save emergency contact');
    }
  };

  const handleSaveProtocol = async () => {
    try {
      const token = localStorage.getItem('soho_auth_token');
      const url = `${API_BASE_URL}/transport-manager/emergency-management/protocols`;
      const config = { headers: { Authorization: `Bearer ${token}` } };
      if (editingProtocol?.id) {
        await axios.patch(`${url}/${editingProtocol.id}`, protocolForm, config);
      } else {
        await axios.post(url, protocolForm, config);
      }
      setShowProtocolModal(false);
      setEditingProtocol(null);
      setProtocolForm({ title: '', description: '', type: 'Medical' });
      await fetchEmergencyData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save emergency protocol');
    }
  };

  const handleDeleteContact = async (id: number) => {
    if (!confirm('Delete this emergency contact?')) return;
    try {
      const token = localStorage.getItem('soho_auth_token');
      await axios.delete(`${API_BASE_URL}/transport-manager/emergency-management/contacts/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchEmergencyData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete emergency contact');
    }
  };

  const handleDeleteProtocol = async (id: number) => {
    if (!confirm('Delete this emergency protocol?')) return;
    try {
      const token = localStorage.getItem('soho_auth_token');
      await axios.delete(`${API_BASE_URL}/transport-manager/emergency-management/protocols/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchEmergencyData();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete emergency protocol');
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'High': return '#dc2626';
      case 'Medium': return '#f59e0b';
      case 'Low': return '#10b981';
      default: return '#6b7280';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'Medical': return '#ef4444';
      case 'Accident': return '#f97316';
      case 'Breakdown': return '#eab308';
      case 'Weather': return '#3b82f6';
      case 'Security': return '#8b5cf6';
      default: return '#6b7280';
    }
  };

  if (loading) return <div className="loading">Loading emergency management...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="emergency-management">
      <div className="header">
        <h2>Emergency Management</h2>
        <div className="tabs">
          <button 
            className={activeTab === 'contacts' ? 'active' : ''}
            onClick={() => setActiveTab('contacts')}
          >
            Emergency Contacts
          </button>
          <button 
            className={activeTab === 'protocols' ? 'active' : ''}
            onClick={() => setActiveTab('protocols')}
          >
            Emergency Protocols
          </button>
        </div>
      </div>

      {activeTab === 'contacts' && (
        <div className="contacts-section">
          <div className="section-header">
            <h3>Emergency Contacts</h3>
            <button 
              className="btn-add"
              onClick={() => {
                setEditingContact(null);
                setContactForm({ name: '', role: '', phone: '', email: '', priority: 'Medium' });
                setShowContactModal(true);
              }}
            >
              Add Contact
            </button>
          </div>
          <div className="contacts-grid">
            {contacts.map((contact) => (
              <div key={contact.id} className="contact-card">
                <div className="contact-header">
                  <span className="contact-name">{contact.name}</span>
                  <span 
                    className="priority-badge"
                    style={{ backgroundColor: getPriorityColor(contact.priority) }}
                  >
                    {contact.priority}
                  </span>
                </div>
                <div className="contact-details">
                  <p><strong>Role:</strong> {contact.role}</p>
                  <p><strong>Phone:</strong> {contact.phone}</p>
                  <p><strong>Email:</strong> {contact.email}</p>
                </div>
                <div className="contact-actions">
                  <button 
                    className="btn-edit"
                    onClick={() => {
                      setEditingContact(contact);
                      setContactForm({ ...contact, email: contact.email || '' });
                      setShowContactModal(true);
                    }}
                  >
                    Edit
                  </button>
                  <button 
                    className="btn-delete"
                    onClick={() => contact.id && handleDeleteContact(contact.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'protocols' && (
        <div className="protocols-section">
          <div className="section-header">
            <h3>Emergency Protocols</h3>
            <button 
              className="btn-add"
              onClick={() => {
                setEditingProtocol(null);
                setProtocolForm({ title: '', description: '', type: 'Medical' });
                setShowProtocolModal(true);
              }}
            >
              Add Protocol
            </button>
          </div>
          <div className="protocols-list">
            {protocols.map((protocol) => (
              <div key={protocol.id} className="protocol-card">
                <div className="protocol-header">
                  <span className="protocol-title">{protocol.title}</span>
                  <span 
                    className="type-badge"
                    style={{ backgroundColor: getTypeColor(protocol.type) }}
                  >
                    {protocol.type}
                  </span>
                </div>
                <p className="protocol-description">{protocol.description}</p>
                <div className="protocol-actions">
                  <button 
                    className="btn-edit"
                    onClick={() => {
                      setEditingProtocol(protocol);
                      setProtocolForm(protocol);
                      setShowProtocolModal(true);
                    }}
                  >
                    Edit
                  </button>
                  <button 
                    className="btn-delete"
                    onClick={() => protocol.id && handleDeleteProtocol(protocol.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showContactModal && (
        createPortal(<div className="modal-overlay" onClick={() => setShowContactModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingContact ? 'Edit Contact' : 'Add Contact'}</h3>
              <button className="close-btn" onClick={() => setShowContactModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Name</label>
                <input
                  type="text"
                  value={contactForm.name}
                  onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Role</label>
                <input
                  type="text"
                  value={contactForm.role}
                  onChange={(e) => setContactForm({ ...contactForm, role: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Phone</label>
                <input
                  type="text"
                  value={contactForm.phone}
                  onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Priority</label>
                <select
                  value={contactForm.priority}
                  onChange={(e) => setContactForm({ ...contactForm, priority: e.target.value as any })}
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <div className="modal-actions">
                <button className="btn-cancel" onClick={() => setShowContactModal(false)}>Cancel</button>
                <button className="btn-confirm" onClick={handleSaveContact}>Save</button>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}

      {showProtocolModal && (
        createPortal(<div className="modal-overlay" onClick={() => setShowProtocolModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingProtocol ? 'Edit Protocol' : 'Add Protocol'}</h3>
              <button className="close-btn" onClick={() => setShowProtocolModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Title</label>
                <input
                  type="text"
                  value={protocolForm.title}
                  onChange={(e) => setProtocolForm({ ...protocolForm, title: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Type</label>
                <select
                  value={protocolForm.type}
                  onChange={(e) => setProtocolForm({ ...protocolForm, type: e.target.value as any })}
                >
                  <option value="Medical">Medical</option>
                  <option value="Accident">Accident</option>
                  <option value="Breakdown">Breakdown</option>
                  <option value="Weather">Weather</option>
                  <option value="Security">Security</option>
                </select>
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={protocolForm.description}
                  onChange={(e) => setProtocolForm({ ...protocolForm, description: e.target.value })}
                  rows={4}
                />
              </div>
              <div className="modal-actions">
                <button className="btn-cancel" onClick={() => setShowProtocolModal(false)}>Cancel</button>
                <button className="btn-confirm" onClick={handleSaveProtocol}>Save</button>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}
    </div>
  );
};

export default EmergencyManagement;
