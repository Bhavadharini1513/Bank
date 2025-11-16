const express = require('express');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const adminController = require('../controllers/adminController');

const router = express.Router();

// Get all users (admin/manager only)
router.get('/users', authenticate, authorize('admin', 'manager'), adminController.getAllUsers);

// Update user role (admin only)
router.put('/users/:id/role', authenticate, authorize('admin'), adminController.updateUserRole);

// Update KYC status (manager/admin only)
router.put('/users/:id/kyc', authenticate, authorize('admin', 'manager'), adminController.updateKYCStatus);

// Deactivate user (admin only)
router.put('/users/:id/deactivate', authenticate, authorize('admin'), adminController.deactivateUser);

// Get all transactions (admin only)
router.get('/transactions', authenticate, authorize('admin'), adminController.getAllTransactions);

// Get system statistics (admin only)
router.get('/stats', authenticate, authorize('admin'), adminController.getStats);

// Get branch-level reports (manager/admin only)
router.get('/reports', authenticate, authorize('admin', 'manager'), adminController.getStats);

module.exports = router;
