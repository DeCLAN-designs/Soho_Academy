import { useState, useEffect } from 'react';
import { formatDateInAppTimeZone } from '../../../../../../utils/dateTime';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { apiUrl } from '../../../../../../lib/api';
import ListPagination, { LIST_PAGE_SIZE } from '../../../../shared/ListPagination';
import './Announcements.css';

interface Announcement {
  id: number;
  title: string;
  content: string;
  target_audience: string;
  created_by_user_id: number;
  creator_first_name: string;
  creator_last_name: string;
  published_at: string | null;
  status: 'Draft' | 'Published' | 'Archived';
  created_at: string;
}

const Announcements = () => {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'All' | 'Draft' | 'Published' | 'Archived'>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    targetAudience: 'All',
    status: 'Draft' as Announcement['status'],
  });

  useEffect(() => {
    fetchAnnouncements();
  }, [filter]);

  const fetchAnnouncements = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('soho_auth_token');
      const response = await axios.get(apiUrl('/transport-manager/announcements'), {
        headers: { Authorization: `Bearer ${token}` },
        params: filter !== 'All' ? { status: filter } : {},
      });
      setAnnouncements(response.data.data.announcements || []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to fetch announcements');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => {
    setEditingAnnouncement(null);
    setFormData({ title: '', content: '', targetAudience: 'All', status: 'Draft' });
    setShowModal(true);
  };

  const handleEdit = (announcement: Announcement) => {
    setEditingAnnouncement(announcement);
    setFormData({
      title: announcement.title,
      content: announcement.content,
      targetAudience: announcement.target_audience,
      status: announcement.status,
    });
    setShowModal(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this announcement?')) return;
    
    try {
      const token = localStorage.getItem('soho_auth_token');
      await axios.delete(apiUrl(`/transport-manager/announcements/${id}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchAnnouncements();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete announcement');
    }
  };

  const handleSubmit = async () => {
    try {
      const token = localStorage.getItem('soho_auth_token');
      const payload = {
        title: formData.title,
        content: formData.content,
        targetAudience: formData.targetAudience,
        status: formData.status,
      };

      if (editingAnnouncement) {
        await axios.patch(apiUrl(`/transport-manager/announcements/${editingAnnouncement.id}`), payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } else {
        await axios.post(apiUrl('/transport-manager/announcements'), payload, {
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      
      setShowModal(false);
      fetchAnnouncements();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save announcement');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Draft': return '#6b7280';
      case 'Published': return '#10b981';
      case 'Archived': return '#f59e0b';
      default: return '#6b7280';
    }
  };

  const filteredAnnouncements = announcements.filter(announcement => {
    const query = searchTerm.trim().toLowerCase();
    return !query || [
      announcement.title,
      announcement.content,
      announcement.target_audience,
      announcement.creator_first_name,
      announcement.creator_last_name,
      announcement.status,
    ].some(value => value?.toLowerCase().includes(query));
  });
  const pageCount = Math.max(1, Math.ceil(filteredAnnouncements.length / LIST_PAGE_SIZE));
  const visiblePage = Math.min(currentPage, pageCount);
  const visibleAnnouncements = filteredAnnouncements.slice(
    (visiblePage - 1) * LIST_PAGE_SIZE,
    visiblePage * LIST_PAGE_SIZE
  );

  if (loading) return <div className="loading">Loading announcements...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="announcements">
      <div className="header">
        <h2>Announcements</h2>
        <div className="actions">
          <select 
            value={filter} 
            onChange={(e) => {
              setFilter(e.target.value as typeof filter);
              setCurrentPage(1);
            }}
            className="filter-select"
          >
            <option value="All">All Status</option>
            <option value="Draft">Draft</option>
            <option value="Published">Published</option>
            <option value="Archived">Archived</option>
          </select>
          <button className="btn-add" onClick={handleCreate}>
            Create Announcement
          </button>
          <input
            type="search"
            className="filter-select"
            placeholder="Search announcements..."
            aria-label="Search announcements"
            value={searchTerm}
            onChange={event => {
              setSearchTerm(event.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      <div className="announcements-list">
        {filteredAnnouncements.length === 0 ? (
          <div className="no-data">No announcements found</div>
        ) : (
          visibleAnnouncements.map((announcement) => (
            <div key={announcement.id} className="announcement-card">
              <div className="announcement-header">
                <h3>{announcement.title}</h3>
                <span 
                  className="status-badge"
                  style={{ backgroundColor: getStatusColor(announcement.status) }}
                >
                  {announcement.status}
                </span>
              </div>
              <div className="announcement-body">
                <p>{announcement.content}</p>
                <div className="announcement-meta">
                  <span><strong>Target:</strong> {announcement.target_audience}</span>
                  <span><strong>Created by:</strong> {announcement.creator_first_name} {announcement.creator_last_name}</span>
                  <span><strong>Created:</strong> {formatDateInAppTimeZone(announcement.created_at)}</span>
                  {announcement.published_at && (
                    <span><strong>Published:</strong> {formatDateInAppTimeZone(announcement.published_at)}</span>
                  )}
                </div>
                <ListPagination
                  page={visiblePage}
                  totalItems={filteredAnnouncements.length}
                  onPageChange={setCurrentPage}
                  itemLabel="announcements"
                />
              </div>
              <div className="announcement-actions">
                <button className="btn-edit" onClick={() => handleEdit(announcement)}>Edit</button>
                <button className="btn-delete" onClick={() => handleDelete(announcement.id)}>Delete</button>
              </div>
            </div>
          ))
        )}
      </div>

      {showModal && (
        createPortal(<div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingAnnouncement ? 'Edit Announcement' : 'Create Announcement'}</h3>
              <button className="close-btn" onClick={() => setShowModal(false)}>×</button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Title *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Content *</label>
                <textarea
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  rows={5}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Target Audience</label>
                  <select
                    value={formData.targetAudience}
                    onChange={(e) => setFormData({ ...formData, targetAudience: e.target.value })}
                  >
                    <option value="All">All</option>
                    <option value="Staff">Staff</option>
                    <option value="Parents">Parents</option>
                    <option value="Drivers">Drivers</option>
                    <option value="Bus Assistants">Bus Assistants</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                  >
                    <option value="Draft">Draft</option>
                    <option value="Published">Published</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              </div>
              <div className="modal-actions">
                <button className="btn-cancel" onClick={() => setShowModal(false)}>Cancel</button>
                <button className="btn-confirm" onClick={handleSubmit}>Save</button>
              </div>
            </div>
          </div>
        </div>, document.body)
      )}
    </div>
  );
};

export default Announcements;
