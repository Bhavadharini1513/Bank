const express = require('express');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const transactionController = require('../controllers/transactionController');

const router = express.Router();

// Get user's transactions
router.get('/', authenticate, transactionController.getTransactions);

// Get pending transactions (manager/admin only)
router.get('/pending', authenticate, authorize('admin', 'manager'), transactionController.getPendingTransactions);

// Create new transaction (transfer, deposit, withdrawal)
router.post('/', authenticate, transactionController.createTransaction);

// Get transaction by ID
router.get('/:id', authenticate, transactionController.getTransactionById);

// Approve/reject transaction (manager/admin only)
router.put('/:id/approve', authenticate, authorize('admin', 'manager'), transactionController.approveTransaction);

// Delete transaction (admin only)
router.delete('/:id', authenticate, authorize('admin'), transactionController.deleteTransaction);

module.exports = router;
