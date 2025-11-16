const Transaction = require('../models/Transaction');
const Account = require('../models/Account');

// Get user's transactions
exports.getTransactions = async (req, res) => {
  try {
    let transactions;
    if (req.user.role === 'admin' || req.user.role === 'manager') {
      // Admins and managers can see all transactions
      transactions = await Transaction.find()
        .populate({
          path: 'fromAccount',
          select: 'accountNumber',
          match: { _id: { $exists: true } }
        })
        .populate({
          path: 'toAccount',
          select: 'accountNumber',
          match: { _id: { $exists: true } }
        })
        .sort({ createdAt: -1 });
    } else {
      // Customers can only see transactions involving their accounts
      const userAccounts = await Account.find({ user: req.user._id }).select('_id');
      const accountIds = userAccounts.map(acc => acc._id);

      transactions = await Transaction.find({
        $or: [
          { fromAccount: { $in: accountIds } },
          { toAccount: { $in: accountIds } }
        ]
      })
        .populate({
          path: 'fromAccount',
          select: 'accountNumber',
          match: { _id: { $exists: true } }
        })
        .populate({
          path: 'toAccount',
          select: 'accountNumber',
          match: { _id: { $exists: true } }
        })
        .sort({ createdAt: -1 });
    }
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get pending transactions (manager/admin only)
exports.getPendingTransactions = async (req, res) => {
  try {
    const transactions = await Transaction.find({ status: 'pending' })
      .populate('fromAccount', 'accountNumber')
      .populate('toAccount', 'accountNumber')
      .sort({ createdAt: -1 });
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Create new transaction
exports.createTransaction = async (req, res) => {
  try {
    const { fromAccountId, toAccountId, amount, type, description } = req.body;

    // Validate required fields
    if (!amount || !type) {
      return res.status(400).json({ message: 'Amount and type are required' });
    }

    // Handle different transaction types
    let fromAccount = null;
    let toAccount = null;

    if (type === 'deposit') {
      // Deposit: only need toAccount
      if (!toAccountId) {
        return res.status(400).json({ message: 'Target account is required for deposit' });
      }
      toAccount = await Account.findById(toAccountId);
      if (!toAccount) {
        return res.status(404).json({ message: 'Target account not found' });
      }

      // Check if user owns the account (unless admin/manager)
      if (req.user.role === 'customer' && toAccount.user.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Access denied' });
      }

    } else if (type === 'withdrawal') {
      // Withdrawal: only need fromAccount
      if (!fromAccountId) {
        return res.status(400).json({ message: 'Source account is required for withdrawal' });
      }
      fromAccount = await Account.findById(fromAccountId);
      if (!fromAccount) {
        return res.status(404).json({ message: 'Source account not found' });
      }

      // Check if user owns the account (unless admin/manager)
      if (req.user.role === 'customer' && fromAccount.user.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Access denied' });
      }

      // Check sufficient balance
      if (fromAccount.balance < amount) {
        return res.status(400).json({ message: 'Insufficient balance' });
      }

    } else if (type === 'transfer') {
      // Transfer: need both accounts
      if (!fromAccountId || !toAccountId) {
        return res.status(400).json({ message: 'Source and target accounts are required for transfer' });
      }

      fromAccount = await Account.findById(fromAccountId);
      toAccount = await Account.findById(toAccountId);

      if (!fromAccount || !toAccount) {
        return res.status(404).json({ message: 'Account not found' });
      }

      // Check if user owns the fromAccount (unless admin/manager)
      if (req.user.role === 'customer' && fromAccount.user.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Access denied' });
      }

      // Check sufficient balance
      if (fromAccount.balance < amount) {
        return res.status(400).json({ message: 'Insufficient balance' });
      }
    }

    // Create transaction
    const transaction = new Transaction({
      fromAccount: fromAccount ? fromAccount._id : null,
      toAccount: toAccount ? toAccount._id : null,
      amount,
      type,
      description,
    });

    // For large transactions (> $1000), require approval
    if (amount > 1000 && (req.user.role === 'customer' || req.user.role === 'manager')) {
      transaction.status = 'pending';
    } else {
      // Update account balances immediately for small transactions or admin actions
      if (type === 'transfer' || type === 'withdrawal') {
        fromAccount.balance -= amount;
        await fromAccount.save();
      }

      if (type === 'transfer' || type === 'deposit') {
        toAccount.balance += amount;
        await toAccount.save();
      }

      transaction.status = 'completed';
      transaction.completedAt = new Date();
    }

    await transaction.save();

    await transaction.populate('fromAccount', 'accountNumber');
    await transaction.populate('toAccount', 'accountNumber');

    res.status(201).json({ message: 'Transaction completed successfully', transaction });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Get transaction by ID
exports.getTransactionById = async (req, res) => {
  try {
    const transaction = await Transaction.findById(req.params.id)
      .populate('fromAccount', 'accountNumber')
      .populate('toAccount', 'accountNumber');

    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    // Check permissions
    const userAccounts = await Account.find({ user: req.user._id }).select('_id');
    const accountIds = userAccounts.map(acc => acc._id.toString());

    if (req.user.role === 'customer' &&
        !accountIds.includes(transaction.fromAccount._id.toString()) &&
        !accountIds.includes(transaction.toAccount._id.toString())) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(transaction);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Approve or reject transaction (manager/admin only)
exports.approveTransaction = async (req, res) => {
  try {
    const { status } = req.body; // 'approved' or 'rejected'
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status. Must be approved or rejected.' });
    }

    const transaction = await Transaction.findById(req.params.id).populate('fromAccount').populate('toAccount');
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    if (transaction.status !== 'pending') {
      return res.status(400).json({ message: 'Transaction is not pending approval' });
    }

    transaction.status = status;
    transaction.approvedBy = req.user._id;

    if (status === 'approved') {
      // Update account balances
      if (transaction.type === 'transfer' || transaction.type === 'withdrawal') {
        transaction.fromAccount.balance -= transaction.amount;
        await transaction.fromAccount.save();
      }

      if (transaction.type === 'transfer' || transaction.type === 'deposit') {
        transaction.toAccount.balance += transaction.amount;
        await transaction.toAccount.save();
      }

      transaction.status = 'completed';
      transaction.completedAt = new Date();
    }

    await transaction.save();

    await transaction.populate('fromAccount', 'accountNumber');
    await transaction.populate('toAccount', 'accountNumber');
    await transaction.populate('approvedBy', 'name');

    res.json({ message: `Transaction ${status} successfully`, transaction });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Delete transaction
exports.deleteTransaction = async (req, res) => {
  try {
    const transaction = await Transaction.findByIdAndDelete(req.params.id);
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
