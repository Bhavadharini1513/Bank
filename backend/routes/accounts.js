const express = require('express');
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/role');
const accountController = require('../controllers/accountController');

const router = express.Router();

// Get user's accounts
router.get('/', authenticate, accountController.getAccounts);

// Create new account (all authenticated users can create accounts)
router.post('/', authenticate, accountController.createAccount);

// Get account by ID
router.get('/:id', authenticate, accountController.getAccountById);

// Update account
router.put('/:id', authenticate, authorize('admin', 'manager'), accountController.updateAccount);

// Delete account (admin only)
router.delete('/:id', authenticate, authorize('admin'), accountController.deleteAccount);

module.exports = router;
