const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();
const db = require('./database');
const { authenticateToken, JWT_SECRET } = require('./middleware/auth');
const { ensureExtendedSchema, seedExtendedSampleData, ensureUserDefaultWallet } = require('./schema');
const { createRateLimiter } = require('./src/middlewares/rateLimit.middleware');
const { errorHandler, asyncHandler } = require('./src/middlewares/error.middleware');
const walletService = require('./src/services/wallet.service');
const budgetService = require('./src/services/budget.service');
const recurringService = require('./src/services/recurring.service');
const transactionService = require('./src/services/transaction.service');

const groupsRouter = require('./routes/groups');
const projectsRouter = require('./routes/projects');
const reportsRouter = require('./routes/reports');
const settingsRouter = require('./routes/settings');
const walletsRouter = require('./src/routes/wallets.routes');
const budgetsRouter = require('./src/routes/budgets.routes');
const recurringRouter = require('./src/routes/recurring.routes');
const aiRouter = require('./src/routes/ai.routes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Bảo vệ API Auth chống brute-force
const authLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  message: 'Quá nhiều lần đăng nhập/đăng ký. Vui lòng thử lại sau 1 phút.'
});
app.use('/api/auth', authLimiter);

app.use('/api/groups', groupsRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/wallets', walletsRouter);
app.use('/api/budgets', budgetsRouter);
app.use('/api/recurring', recurringRouter);
app.use('/api/ai', aiRouter);

// ========================
// API AUTH
// ========================

// 1. Đăng ký tài khoản
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin' });
  }

  try {
    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) return res.status(400).json({ message: 'Email đã tồn tại' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, hashedPassword]
    );

    await ensureUserDefaultWallet(db, result.insertId);
    await db.query(
      'UPDATE data_shares SET recipient_user_id = ? WHERE LOWER(recipient_email) = LOWER(?) AND recipient_user_id IS NULL',
      [result.insertId, email]
    );
    res.status(201).json({ message: 'Đăng ký thành công', userId: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 2. Đăng nhập
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [users] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (users.length === 0) return res.status(400).json({ message: 'Tài khoản không tồn tại' });

    const user = users[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    
    if (!validPassword) return res.status(400).json({ message: 'Mật khẩu không đúng' });

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    
    res.json({
      message: 'Đăng nhập thành công',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        monthlyBudgetLimit: Number(user.monthly_budget_limit ?? 10000000),
        savingsTargetRate: Number(user.savings_target_rate ?? 20)
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// ========================
// API USER PROFILE & SECURITY
// ========================

// 1. Lấy thông tin cá nhân
app.get('/api/user/profile', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [users] = await db.query(
      'SELECT id, name, email, monthly_budget_limit, savings_target_rate FROM users WHERE id = ?',
      [userId]
    );
    if (users.length === 0) return res.status(404).json({ message: 'Không tìm thấy người dùng' });
    const u = users[0];
    res.json({
      id: u.id,
      name: u.name,
      email: u.email,
      monthlyBudgetLimit: Number(u.monthly_budget_limit ?? 10000000),
      savingsTargetRate: Number(u.savings_target_rate ?? 20)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 2. Cập nhật thông tin cá nhân (name, email)
app.put('/api/user/profile', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const { name, email } = req.body;
  if (!name || !email) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin' });
  }

  try {
    // Kiểm tra trùng lặp email với tài khoản khác
    const [existing] = await db.query('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
    if (existing.length > 0) return res.status(400).json({ message: 'Email đã tồn tại ở tài khoản khác' });

    await db.query('UPDATE users SET name = ?, email = ? WHERE id = ?', [name, email, userId]);
    res.json({ message: 'Cập nhật thông tin cá nhân thành công', user: { id: userId, name, email } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 3. Thay đổi mật khẩu
app.put('/api/user/password', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ message: 'Vui lòng nhập mật khẩu cũ và mật khẩu mới' });
  }

  try {
    const [users] = await db.query('SELECT * FROM users WHERE id = ?', [userId]);
    if (users.length === 0) return res.status(404).json({ message: 'Không tìm thấy người dùng' });

    const user = users[0];
    const validPassword = await bcrypt.compare(oldPassword, user.password_hash);
    if (!validPassword) return res.status(400).json({ message: 'Mật khẩu cũ không chính xác' });

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashedPassword, userId]);
    res.json({ message: 'Thay đổi mật khẩu thành công' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 4. Lưu hạn mức chi tiêu tháng & mục tiêu tiết kiệm tháng theo từng user
app.put('/api/user/financial-preferences', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const rawLimit = req.body.monthly_budget_limit ?? req.body.monthlyBudgetLimit;
  const rawRate = req.body.savings_target_rate ?? req.body.savingsTargetRate;

  const monthlyBudgetLimit = rawLimit !== undefined ? Number(rawLimit) : undefined;
  const savingsTargetRate = rawRate !== undefined ? Number(rawRate) : undefined;

  if (monthlyBudgetLimit !== undefined && (!Number.isFinite(monthlyBudgetLimit) || monthlyBudgetLimit < 0)) {
    return res.status(400).json({ message: 'Hạn mức chi tiêu tháng không hợp lệ' });
  }
  if (savingsTargetRate !== undefined && (!Number.isFinite(savingsTargetRate) || savingsTargetRate < 0 || savingsTargetRate > 100)) {
    return res.status(400).json({ message: 'Mục tiêu tiết kiệm phải nằm trong khoảng 0% - 100%' });
  }

  try {
    const [rows] = await db.query(
      'SELECT monthly_budget_limit, savings_target_rate FROM users WHERE id = ?',
      [userId]
    );
    if (!rows.length) return res.status(404).json({ message: 'Không tìm thấy người dùng' });

    const nextLimit = monthlyBudgetLimit !== undefined ? monthlyBudgetLimit : Number(rows[0].monthly_budget_limit ?? 10000000);
    const nextRate = savingsTargetRate !== undefined ? Math.round(savingsTargetRate) : Number(rows[0].savings_target_rate ?? 20);

    await db.query(
      'UPDATE users SET monthly_budget_limit = ?, savings_target_rate = ? WHERE id = ?',
      [nextLimit, nextRate, userId]
    );

    res.json({
      message: 'Đã lưu cấu hình hạn mức & mục tiêu tiết kiệm',
      monthlyBudgetLimit: nextLimit,
      savingsTargetRate: nextRate
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// ========================
// API DASHBOARD & TRANSACTIONS
// ========================

// Lấy thống kê tổng quan (Thu, Chi, Số Dư, Đa ví, Cảnh báo Ngân sách)
app.get('/api/dashboard/summary', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const currentMonth = req.query.month ? parseInt(req.query.month, 10) : new Date().getMonth() + 1;
  const currentYear = req.query.year ? parseInt(req.query.year, 10) : new Date().getFullYear();

  // Tự động thực thi giao dịch định kỳ đến hạn (nếu có)
  await recurringService.executeDueRecurring(userId);

  const [results] = await db.query(`
    SELECT 
      COALESCE(t.type, c.type) as txType,
      SUM(t.amount) as total
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE t.user_id = ? 
      AND MONTH(t.date) = ? 
      AND YEAR(t.date) = ?
      AND COALESCE(t.type, c.type) IN ('income', 'expense')
    GROUP BY txType
  `, [userId, currentMonth, currentYear]);

  let totalIncome = 0;
  let totalExpense = 0;

  results.forEach(row => {
    if (row.txType === 'income') totalIncome += Number(row.total);
    if (row.txType === 'expense') totalExpense += Number(row.total);
  });

  // Tính số dư khả dụng & tài sản ròng từ bảng wallets
  const { wallets, summary: walletSummary } = await walletService.listWalletsWithSummary(userId);
  const currentBalance = walletSummary.liquidCash;

  // Cảnh báo ngân sách tháng đang xem
  const budgets = await budgetService.getMonthlyBudgets(userId, currentMonth, currentYear);
  const budgetAlerts = budgets.filter((b) => b.alertStatus !== 'ok');

  // Chi tiết theo danh mục (chỉ tính chi phí)
  const [expenseByCat] = await db.query(`
    SELECT c.name as name, SUM(t.amount) as amount, c.color
    FROM transactions t
    JOIN categories c ON t.category_id = c.id
    WHERE t.user_id = ? AND COALESCE(t.type, c.type) = 'expense' 
      AND MONTH(t.date) = ? AND YEAR(t.date) = ?
    GROUP BY c.id, c.name, c.color
  `, [userId, currentMonth, currentYear]);

  // Chi tiết thu nhập theo danh mục
  const [incomeByCat] = await db.query(`
    SELECT c.name as name, SUM(t.amount) as amount, c.color
    FROM transactions t
    JOIN categories c ON t.category_id = c.id
    WHERE t.user_id = ? AND COALESCE(t.type, c.type) = 'income' 
      AND MONTH(t.date) = ? AND YEAR(t.date) = ?
    GROUP BY c.id, c.name, c.color
  `, [userId, currentMonth, currentYear]);

  // Thống kê thu nhập và chi tiêu theo tuần (trong tháng được chọn)
  const [weeklyRaw] = await db.query(`
    SELECT 
      FLOOR((DAY(t.date) - 1) / 7) + 1 AS week,
      COALESCE(t.type, c.type) as txType,
      SUM(t.amount) as amount
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE t.user_id = ?
      AND MONTH(t.date) = ? AND YEAR(t.date) = ?
      AND COALESCE(t.type, c.type) IN ('income', 'expense')
    GROUP BY week, txType
    ORDER BY week ASC
  `, [userId, currentMonth, currentYear]);

  const weeklyData = [
    { name: 'Tuần 1', income: 0, expense: 0 },
    { name: 'Tuần 2', income: 0, expense: 0 },
    { name: 'Tuần 3', income: 0, expense: 0 },
    { name: 'Tuần 4', income: 0, expense: 0 },
  ];
  weeklyRaw.forEach(row => {
    const weekIndex = Math.min(Number(row.week) - 1, 3);
    if (row.txType === 'income') {
      weeklyData[weekIndex].income += Number(row.amount);
    } else if (row.txType === 'expense') {
      weeklyData[weekIndex].expense += Number(row.amount);
    }
  });

  // Lấy danh sách các ngày có giao dịch trong tháng
  const [txDaysRaw] = await db.query(`
    SELECT DISTINCT DAY(date) as day
    FROM transactions
    WHERE user_id = ? AND MONTH(date) = ? AND YEAR(date) = ?
  `, [userId, currentMonth, currentYear]);
  const transactionDays = txDaysRaw.map(r => r.day);

  // Lấy ngày có giao dịch ở tháng trước & tháng sau (để hiện chấm đỏ mờ ở các ô ngoài tháng trên lịch)
  const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;
  const [prevTxDaysRaw] = await db.query(`
    SELECT DISTINCT DAY(date) as day
    FROM transactions
    WHERE user_id = ? AND MONTH(date) = ? AND YEAR(date) = ?
  `, [userId, prevMonth, prevYear]);
  const prevMonthTransactionDays = prevTxDaysRaw.map(r => r.day);

  const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
  const nextYear = currentMonth === 12 ? currentYear + 1 : currentYear;
  const [nextTxDaysRaw] = await db.query(`
    SELECT DISTINCT DAY(date) as day
    FROM transactions
    WHERE user_id = ? AND MONTH(date) = ? AND YEAR(date) = ?
  `, [userId, nextMonth, nextYear]);
  const nextMonthTransactionDays = nextTxDaysRaw.map(r => r.day);

  // Lấy chi tiết các giao dịch trong tháng (bao gồm cả chuyển tiền nội bộ)
  const [recentTransactions] = await db.query(`
    SELECT t.id, t.amount, t.date, t.description, t.wallet_id, t.destination_wallet_id, t.transfer_fee,
           COALESCE(c.name, 'Chuyển tiền nội bộ') as category_name,
           COALESCE(t.type, c.type) as type,
           COALESCE(c.color, '#8b5cf6') as color,
           w.name as wallet_name,
           dw.name as destination_wallet_name,
           DAY(t.date) as event_day
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    LEFT JOIN wallets w ON t.wallet_id = w.id
    LEFT JOIN wallets dw ON t.destination_wallet_id = dw.id
    WHERE t.user_id = ? AND MONTH(t.date) = ? AND YEAR(t.date) = ?
    ORDER BY t.date DESC, t.id DESC
  `, [userId, currentMonth, currentYear]);

  const [userPrefRows] = await db.query(
    'SELECT monthly_budget_limit, savings_target_rate FROM users WHERE id = ?',
    [userId]
  );
  const monthlyBudgetLimit = userPrefRows.length ? Number(userPrefRows[0].monthly_budget_limit ?? 10000000) : 10000000;
  const savingsTargetRate = userPrefRows.length ? Number(userPrefRows[0].savings_target_rate ?? 20) : 20;

  const [activeReminders] = await db.query(
    'SELECT id, title, reminder_type, reminder_time, repeat_rule, note FROM user_reminders WHERE user_id = ? AND is_enabled = TRUE ORDER BY reminder_time ASC',
    [userId]
  );

  res.json({
    totalIncome,
    totalExpense,
    currentBalance,
    monthlyBudgetLimit,
    savingsTargetRate,
    activeReminders,
    walletSummary,
    wallets,
    budgetAlerts,
    expenseByCat,
    incomeByCat,
    weeklyData,
    transactionDays,
    prevMonthTransactionDays,
    nextMonthTransactionDays,
    recentTransactions
  });
}));

// Lấy danh sách giao dịch (kèm tên nguồn tiền & chuyển tiền nội bộ)
app.get('/api/transactions', authenticateToken, asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [transactions] = await db.query(`
    SELECT t.id, t.amount, t.date, t.description, t.wallet_id, t.destination_wallet_id, t.transfer_fee,
           COALESCE(c.name, 'Chuyển tiền nội bộ') as category_name,
           COALESCE(t.type, c.type) as type,
           COALESCE(c.color, '#8b5cf6') as color,
           c.id as category_id,
           w.name as wallet_name,
           dw.name as destination_wallet_name
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    LEFT JOIN wallets w ON t.wallet_id = w.id
    LEFT JOIN wallets dw ON t.destination_wallet_id = dw.id
    WHERE t.user_id = ?
    ORDER BY t.date DESC, t.id DESC
    LIMIT 200
  `, [userId]);
  res.json(transactions);
}));

// Thêm giao dịch mới (cập nhật số dư ví bằng ACID Transaction)
app.post('/api/transactions', authenticateToken, asyncHandler(async (req, res) => {
  const result = await transactionService.createTransaction(req.user.id, req.body);
  res.status(201).json({ message: 'Đã thêm giao dịch', ...result });
}));

// Xóa giao dịch (hoàn tác số dư ví bằng ACID Transaction)
app.delete('/api/transactions/:id', authenticateToken, asyncHandler(async (req, res) => {
  await transactionService.deleteTransaction(req.user.id, req.params.id);
  res.json({ message: 'Đã xóa giao dịch' });
}));

// Lấy danh mục (mặc định hệ thống + danh mục riêng của user)
app.get('/api/categories', authenticateToken, async (req, res) => {
  try {
    const [categories] = await db.query(
      `SELECT id, user_id, name, type, color, (user_id IS NULL) as is_default
       FROM categories
       WHERE user_id IS NULL OR user_id = ?
       ORDER BY (user_id IS NOT NULL) ASC, type ASC, id ASC`,
      [req.user.id]
    );
    res.json(categories);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

app.use(errorHandler);

async function startServer() {
  try {
    await ensureExtendedSchema(db);
    // Nếu tài khoản mẫu tồn tại và chưa có dữ liệu nhóm/dự án mẫu, khởi tạo mẫu để trải nghiệm ngay
    const [testUsers] = await db.query(`SELECT id, name, email FROM users WHERE email = 'test@finapp.vn' LIMIT 1`);
    if (testUsers.length > 0) {
      await seedExtendedSampleData(db, testUsers[0].id, testUsers[0].name, testUsers[0].email);
    }
    app.listen(PORT, () => {
      console.log(`Server Backend đang chạy tại http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Lỗi khởi động server:', error);
    process.exit(1);
  }
}

startServer();
