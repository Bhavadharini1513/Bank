const Account = require('../models/Account');
const User = require('../models/User');

// Get user's accounts
exports.getAccounts = async (req, res) => {
  try {
    let accounts;
    if (req.user.role === 'admin' || req.user.role === 'manager') {
      // Admins and managers can see all accounts
      accounts = await Account.find().populate('user', 'name email');
    } else {
      // Customers can only see their own accounts
      accounts = await Account.find({ user: req.user._id });
    }
    res.json(accounts);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Create new account
exports.createAccount = async (req, res) => {
  try {
    let userId, accountType, initialBalance;

    if (req.user.role === 'admin' || req.user.role === 'manager') {
      // Admins and managers can create accounts for any user
      ({ userId, accountType, initialBalance } = req.body);
    } else {
      // Customers can only create accounts for themselves
      userId = req.user._id;
      ({ accountType, initialBalance } = req.body);
    }

    // Verify user exists
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Generate unique account number
    const accountNumber = `ACC${Date.now()}${Math.random().toString(36).substr(2, 5).toUpperCase()}`;

    const account = new Account({
      user: userId,
      accountNumber,
      accountType: accountType || 'savings',
      balance: initialBalance || 0,
    });

    await account.save();
    await account.populate('user', 'name email');

    res.status(201).json({ message: 'Account created successfully', account });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get account by ID
exports.getAccountById = async (req, res) => {
  try {
    const account = await Account.findById(req.params.id).populate('user', 'name email');
    if (!account) {
      return res.status(404).json({ message: 'Account not found' });
    }

    // Check if user has permission to view this account
    if (req.user.role !== 'admin' && req.user.role !== 'manager' && account.user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(account);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Update account
exports.updateAccount = async (req, res) => {
  try {
    const { accountType, isActive } = req.body;
    const account = await Account.findByIdAndUpdate(
      req.params.id,
      { accountType, isActive },
      { new: true, runValidators: true }
    ).populate('user', 'name email');

    if (!account) {
      return res.status(404).json({ message: 'Account not found' });
    }

    res.json({ message: 'Account updated successfully', account });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Delete account
exports.deleteAccount = async (req, res) => {
  try {
    const account = await Account.findByIdAndDelete(req.params.id);
    if (!account) {
      return res.status(404).json({ message: 'Account not found' });
    }

    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
