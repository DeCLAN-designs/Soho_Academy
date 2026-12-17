const express = require('express');
const {
  getEmergencyManagement,
  saveContact,
  updateContact,
  deleteContact,
  saveProtocol,
  updateProtocol,
  deleteProtocol,
} = require('../controllers/emergencyManagement.controller.js');
const { authenticate, authorizeRoles } = require('../middlewares/auth.middleware.js');

const router = express.Router();
router.use(authenticate, authorizeRoles('Transport Manager', 'School Admin'));

router.get('/', getEmergencyManagement);
router.post('/contacts', saveContact);
router.patch('/contacts/:id', updateContact);
router.delete('/contacts/:id', deleteContact);
router.post('/protocols', saveProtocol);
router.patch('/protocols/:id', updateProtocol);
router.delete('/protocols/:id', deleteProtocol);

module.exports = router;
