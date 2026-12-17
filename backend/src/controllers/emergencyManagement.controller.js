const pool = require('../config/db.js');

const CONTACT_PRIORITIES = ['High', 'Medium', 'Low'];
const PROTOCOL_TYPES = ['Medical', 'Accident', 'Breakdown', 'Weather', 'Security'];

const sendError = (res, error, fallback) => {
  if (error && error.code === 'ER_NO_SUCH_TABLE') {
    return res.status(503).json({
      success: false,
      message: 'Emergency Management database tables are missing. Apply the emergency management migration.',
    });
  }
  console.error(`${fallback}:`, error);
  return res.status(500).json({ success: false, message: fallback });
};

const getEmergencyManagement = async (_req, res) => {
  try {
    const [contacts] = await pool.query(
      'SELECT id, name, role, phone, email, priority FROM emergency_contacts ORDER BY priority = \'High\' DESC, name ASC'
    );
    const [protocols] = await pool.query(
      'SELECT id, title, description, type FROM emergency_protocols ORDER BY title ASC'
    );
    return res.status(200).json({ success: true, data: { contacts, protocols } });
  } catch (error) {
    return sendError(res, error, 'Failed to fetch emergency management data.');
  }
};

const saveContact = async (req, res) => {
  const { name, role, phone, email, priority = 'Medium' } = req.body || {};
  if (![name, role, phone].every((value) => String(value || '').trim()) || !CONTACT_PRIORITIES.includes(priority)) {
    return res.status(400).json({ success: false, message: 'Name, role, phone, and a valid priority are required.' });
  }

  try {
    const [result] = await pool.query(
      'INSERT INTO emergency_contacts (name, role, phone, email, priority) VALUES (?, ?, ?, ?, ?)',
      [String(name).trim(), String(role).trim(), String(phone).trim(), String(email || '').trim() || null, priority]
    );
    return res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    return sendError(res, error, 'Failed to create emergency contact.');
  }
};

const updateContact = async (req, res) => {
  const { name, role, phone, email, priority } = req.body || {};
  if (![name, role, phone].every((value) => String(value || '').trim()) || !CONTACT_PRIORITIES.includes(priority)) {
    return res.status(400).json({ success: false, message: 'Name, role, phone, and a valid priority are required.' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE emergency_contacts SET name = ?, role = ?, phone = ?, email = ?, priority = ? WHERE id = ?',
      [String(name).trim(), String(role).trim(), String(phone).trim(), String(email || '').trim() || null, priority, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Emergency contact not found.' });
    return res.status(200).json({ success: true, message: 'Emergency contact updated.' });
  } catch (error) {
    return sendError(res, error, 'Failed to update emergency contact.');
  }
};

const deleteContact = async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM emergency_contacts WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Emergency contact not found.' });
    return res.status(200).json({ success: true, message: 'Emergency contact deleted.' });
  } catch (error) {
    return sendError(res, error, 'Failed to delete emergency contact.');
  }
};

const saveProtocol = async (req, res) => {
  const { title, description, type } = req.body || {};
  if (![title, description].every((value) => String(value || '').trim()) || !PROTOCOL_TYPES.includes(type)) {
    return res.status(400).json({ success: false, message: 'Title, description, and a valid protocol type are required.' });
  }
  try {
    const [result] = await pool.query(
      'INSERT INTO emergency_protocols (title, description, type) VALUES (?, ?, ?)',
      [String(title).trim(), String(description).trim(), type]
    );
    return res.status(201).json({ success: true, data: { id: result.insertId } });
  } catch (error) {
    return sendError(res, error, 'Failed to create emergency protocol.');
  }
};

const updateProtocol = async (req, res) => {
  const { title, description, type } = req.body || {};
  if (![title, description].every((value) => String(value || '').trim()) || !PROTOCOL_TYPES.includes(type)) {
    return res.status(400).json({ success: false, message: 'Title, description, and a valid protocol type are required.' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE emergency_protocols SET title = ?, description = ?, type = ? WHERE id = ?',
      [String(title).trim(), String(description).trim(), type, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Emergency protocol not found.' });
    return res.status(200).json({ success: true, message: 'Emergency protocol updated.' });
  } catch (error) {
    return sendError(res, error, 'Failed to update emergency protocol.');
  }
};

const deleteProtocol = async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM emergency_protocols WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Emergency protocol not found.' });
    return res.status(200).json({ success: true, message: 'Emergency protocol deleted.' });
  } catch (error) {
    return sendError(res, error, 'Failed to delete emergency protocol.');
  }
};

module.exports = {
  getEmergencyManagement,
  saveContact,
  updateContact,
  deleteContact,
  saveProtocol,
  updateProtocol,
  deleteProtocol,
};
