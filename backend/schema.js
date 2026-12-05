/**
 * Đảm bảo đầy đủ danh mục Thu và 13 danh mục Chi chuẩn.
 */
async function ensureDefaultCategories(db) {
  const [existing] = await db.query('SELECT id, name, type FROM categories WHERE user_id IS NULL');
  const findByName = (name) => existing.find((c) => c.name === name);

  // Chuẩn hóa tên danh mục cũ nếu chưa có tên mới
  const oldTransport = findByName('Di chuyển');
  if (oldTransport && !findByName('Di chuyển và phương tiện')) {
    await db.query('UPDATE categories SET name = ?, color = ? WHERE id = ?', [
      'Di chuyển và phương tiện',
      '#FBC02D',
      oldTransport.id
    ]);
    oldTransport.name = 'Di chuyển và phương tiện';
  }

  const oldBill = findByName('Hóa đơn');
  if (oldBill && !findByName('Hóa đơn và dịch vụ định kỳ')) {
    await db.query('UPDATE categories SET name = ?, color = ? WHERE id = ?', [
      'Hóa đơn và dịch vụ định kỳ',
      '#EC407A',
      oldBill.id
    ]);
    oldBill.name = 'Hóa đơn và dịch vụ định kỳ';
  }

  const defaultCategories = [
    ['Lương', 'income', '#3b82f6'],
    ['Tiền thưởng', 'income', '#06b6d4'],
    ['Ăn uống', 'expense', '#F57C00'],
    ['Nhà ở và sinh hoạt', 'expense', '#0288D1'],
    ['Di chuyển và phương tiện', 'expense', '#FBC02D'],
    ['Mua sắm', 'expense', '#8D6E63'],
    ['Sức khỏe và y tế', 'expense', '#00897B'],
    ['Giáo dục và phát triển bản thân', 'expense', '#3949AB'],
    ['Giải trí', 'expense', '#AB47BC'],
    ['Thể thao', 'expense', '#43A047'],
    ['Gia đình và con cái', 'expense', '#FB8C00'],
    ['Xã hội và quan hệ', 'expense', '#5E35B1'],
    ['Thú cưng', 'expense', '#00ACC1'],
    ['Hóa đơn và dịch vụ định kỳ', 'expense', '#EC407A'],
    ['Chi phí phát sinh khác', 'expense', '#78909C']
  ];

  const [refreshed] = await db.query('SELECT name, type FROM categories WHERE user_id IS NULL');
  const existingSet = new Set(refreshed.map((c) => `${c.type}:${c.name}`));

  for (const [name, type, color] of defaultCategories) {
    if (!existingSet.has(`${type}:${name}`)) {
      await db.query('INSERT INTO categories (user_id, name, type, color) VALUES (NULL, ?, ?, ?)', [name, type, color]);
    }
  }
}

/**
 * Tạo và đảm bảo đầy đủ các bảng cho nghiệp vụ Tài chính Nhóm & Tài chính Dự án.
 */
async function ensureExtendedSchema(db) {
  // Đảm bảo bảng categories hỗ trợ danh mục mặc định (user_id IS NULL) và danh mục riêng của user
  const [catCols] = await db.query('SHOW COLUMNS FROM categories');
  const catColMap = new Map(catCols.map((c) => [c.Field, c]));
  if (!catColMap.has('user_id')) {
    await db.query('ALTER TABLE categories ADD COLUMN user_id INT NULL AFTER id');
    try {
      await db.query('ALTER TABLE categories ADD CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE');
    } catch {
      // Bỏ qua nếu constraint đã tồn tại
    }
  }

  await ensureDefaultCategories(db);

  // Đảm bảo bảng users có cấu hình hạn mức chi tiêu & mục tiêu tiết kiệm theo từng tài khoản
  const [userCols] = await db.query('SHOW COLUMNS FROM users');
  const userColMap = new Map(userCols.map((c) => [c.Field, c]));
  if (!userColMap.has('monthly_budget_limit')) {
    await db.query('ALTER TABLE users ADD COLUMN monthly_budget_limit DECIMAL(15, 2) NOT NULL DEFAULT 10000000.00');
  }
  if (!userColMap.has('savings_target_rate')) {
    await db.query('ALTER TABLE users ADD COLUMN savings_target_rate TINYINT NOT NULL DEFAULT 20');
  }

  // 1. Bảng Nhóm tài chính
  await db.query(`
    CREATE TABLE IF NOT EXISTS finance_groups (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      description TEXT,
      fund_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      created_by INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 2. Bảng Thành viên nhóm
  await db.query(`
    CREATE TABLE IF NOT EXISTS group_members (
      id INT AUTO_INCREMENT PRIMARY KEY,
      group_id INT NOT NULL,
      user_id INT NULL,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(100) NULL,
      role ENUM('admin', 'member') NOT NULL DEFAULT 'member',
      joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES finance_groups(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  // 3. Bảng Chi tiêu / Đóng góp quỹ nhóm
  // expense_type:
  //   - 'split': thành viên trả trước, chia tiền cho các thành viên khác
  //   - 'fund_in': thành viên đóng tiền vào quỹ chung
  //   - 'fund_out': chi tiêu trực tiếp từ quỹ chung (trừ vào fund_balance)
  await db.query(`
    CREATE TABLE IF NOT EXISTS group_expenses (
      id INT AUTO_INCREMENT PRIMARY KEY,
      group_id INT NOT NULL,
      paid_by_member_id INT NULL,
      expense_type ENUM('split', 'fund_in', 'fund_out') NOT NULL DEFAULT 'split',
      split_type ENUM('equal', 'custom', 'none') NOT NULL DEFAULT 'equal',
      amount DECIMAL(15, 2) NOT NULL,
      date DATE NOT NULL,
      description VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES finance_groups(id) ON DELETE CASCADE,
      FOREIGN KEY (paid_by_member_id) REFERENCES group_members(id) ON DELETE SET NULL
    )
  `);

  // 4. Bảng Chi tiết chia tiền cho từng thành viên
  await db.query(`
    CREATE TABLE IF NOT EXISTS group_expense_splits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      expense_id INT NOT NULL,
      member_id INT NOT NULL,
      share_amount DECIMAL(15, 2) NOT NULL,
      FOREIGN KEY (expense_id) REFERENCES group_expenses(id) ON DELETE CASCADE,
      FOREIGN KEY (member_id) REFERENCES group_members(id) ON DELETE CASCADE
    )
  `);

  // 5. Bảng Thanh toán công nợ giữa các thành viên
  await db.query(`
    CREATE TABLE IF NOT EXISTS group_settlements (
      id INT AUTO_INCREMENT PRIMARY KEY,
      group_id INT NOT NULL,
      from_member_id INT NOT NULL,
      to_member_id INT NOT NULL,
      amount DECIMAL(15, 2) NOT NULL,
      date DATE NOT NULL,
      note VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (group_id) REFERENCES finance_groups(id) ON DELETE CASCADE,
      FOREIGN KEY (from_member_id) REFERENCES group_members(id) ON DELETE CASCADE,
      FOREIGN KEY (to_member_id) REFERENCES group_members(id) ON DELETE CASCADE
    )
  `);

  // 6. Bảng Dự án tài chính
  await db.query(`
    CREATE TABLE IF NOT EXISTS finance_projects (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      name VARCHAR(150) NOT NULL,
      client_name VARCHAR(150) NULL,
      description TEXT,
      status ENUM('planning', 'active', 'completed', 'paused') NOT NULL DEFAULT 'active',
      total_budget DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      expected_revenue DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      start_date DATE NULL,
      end_date DATE NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 7. Bảng Hạng mục ngân sách dự án
  await db.query(`
    CREATE TABLE IF NOT EXISTS project_budgets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      project_id INT NOT NULL,
      category_name VARCHAR(120) NOT NULL,
      allocated_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      color VARCHAR(20) DEFAULT '#3b82f6',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES finance_projects(id) ON DELETE CASCADE
    )
  `);

  // 8. Bảng Giao dịch Thu/Chi của Dự án
  await db.query(`
    CREATE TABLE IF NOT EXISTS project_transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      project_id INT NOT NULL,
      budget_id INT NULL,
      type ENUM('income', 'expense') NOT NULL,
      amount DECIMAL(15, 2) NOT NULL,
      date DATE NOT NULL,
      description VARCHAR(255) NOT NULL,
      status ENUM('approved', 'pending') NOT NULL DEFAULT 'approved',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (project_id) REFERENCES finance_projects(id) ON DELETE CASCADE,
      FOREIGN KEY (budget_id) REFERENCES project_budgets(id) ON DELETE SET NULL
    )
  `);

  // 9. Bảng Quản lý Đa nguồn tiền (Wallets / Accounts)
  await db.query(`
    CREATE TABLE IF NOT EXISTS wallets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      name VARCHAR(100) NOT NULL,
      type ENUM('cash', 'bank', 'e_wallet', 'credit', 'savings') NOT NULL DEFAULT 'cash',
      balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      credit_limit DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      statement_day TINYINT NULL,
      due_day TINYINT NULL,
      color VARCHAR(20) DEFAULT '#3b82f6',
      icon VARCHAR(50) DEFAULT 'wallet',
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 10. Bảng Hạn mức Ngân sách theo danh mục (Budgets)
  await db.query(`
    CREATE TABLE IF NOT EXISTS budgets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      category_id INT NOT NULL,
      amount_limit DECIMAL(15, 2) NOT NULL,
      month TINYINT NOT NULL,
      year INT NOT NULL,
      alert_threshold TINYINT DEFAULT 80,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_cat_month (user_id, category_id, month, year),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )
  `);

  // 11. Bảng Giao dịch Định kỳ (Recurring Transactions)
  await db.query(`
    CREATE TABLE IF NOT EXISTS recurring_transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      wallet_id INT NOT NULL,
      category_id INT NOT NULL,
      amount DECIMAL(15, 2) NOT NULL,
      frequency ENUM('daily', 'weekly', 'monthly', 'yearly') NOT NULL DEFAULT 'monthly',
      day_of_month TINYINT NULL,
      next_run_date DATE NOT NULL,
      description VARCHAR(255),
      is_active BOOLEAN DEFAULT TRUE,
      last_executed_date DATE NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )
  `);

  // 12. Nâng cấp bảng transactions hỗ trợ Đa ví & Chuyển tiền nội bộ (không mất dữ liệu cũ)
  const [txCols] = await db.query('SHOW COLUMNS FROM transactions');
  const colMap = new Map(txCols.map((c) => [c.Field, c]));

  if (colMap.get('category_id')?.Null === 'NO') {
    await db.query('ALTER TABLE transactions MODIFY COLUMN category_id INT NULL');
  }
  if (!colMap.has('wallet_id')) {
    await db.query('ALTER TABLE transactions ADD COLUMN wallet_id INT NULL AFTER user_id');
  }
  if (!colMap.has('type')) {
    await db.query("ALTER TABLE transactions ADD COLUMN type ENUM('income', 'expense', 'transfer') NULL AFTER category_id");
  }
  if (!colMap.has('destination_wallet_id')) {
    await db.query('ALTER TABLE transactions ADD COLUMN destination_wallet_id INT NULL AFTER description');
  }
  if (!colMap.has('transfer_fee')) {
    await db.query('ALTER TABLE transactions ADD COLUMN transfer_fee DECIMAL(15, 2) NOT NULL DEFAULT 0.00 AFTER destination_wallet_id');
  }

  // Đồng bộ cột type cho các giao dịch cũ
  await db.query(`
    UPDATE transactions t
    JOIN categories c ON t.category_id = c.id
    SET t.type = c.type
    WHERE t.type IS NULL
  `);

  // Backfill ví mặc định cho tất cả người dùng hiện có nếu chưa có ví
  const [allUsers] = await db.query('SELECT id FROM users');
  for (const u of allUsers) {
    await ensureUserDefaultWallet(db, u.id);
  }

  // 13. Bảng Chia sẻ dữ liệu (Data Sharing)
  await db.query(`
    CREATE TABLE IF NOT EXISTS data_shares (
      id INT AUTO_INCREMENT PRIMARY KEY,
      owner_user_id INT NOT NULL,
      recipient_email VARCHAR(150) NOT NULL,
      recipient_user_id INT NULL,
      scope ENUM('summary', 'transactions', 'all') NOT NULL DEFAULT 'summary',
      note VARCHAR(255) NULL,
      share_token VARCHAR(64) NOT NULL,
      status ENUM('active', 'revoked') NOT NULL DEFAULT 'active',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_share_token (share_token),
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  // 14. Bảng Lời nhắc nhở cá nhân (User Reminders)
  await db.query(`
    CREATE TABLE IF NOT EXISTS user_reminders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      title VARCHAR(150) NOT NULL,
      reminder_type ENUM('daily_log', 'bill', 'budget', 'custom') NOT NULL DEFAULT 'custom',
      reminder_time VARCHAR(10) NOT NULL DEFAULT '20:00',
      repeat_rule ENUM('daily', 'weekly', 'monthly', 'once') NOT NULL DEFAULT 'daily',
      is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      note VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // 15. Bảng Phản hồi người dùng (User Feedback)
  await db.query(`
    CREATE TABLE IF NOT EXISTS user_feedback (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      category ENUM('bug', 'feature', 'ui', 'other') NOT NULL DEFAULT 'feature',
      rating TINYINT NOT NULL DEFAULT 5,
      subject VARCHAR(150) NOT NULL,
      message TEXT NOT NULL,
      status ENUM('submitted', 'reviewed') NOT NULL DEFAULT 'submitted',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
}

/**
 * Đảm bảo mỗi người dùng luôn có ít nhất 1 ví mặc định và gán giao dịch cũ chưa có wallet_id vào ví đó.
 */
async function ensureUserDefaultWallet(db, userId) {
  const [existingWallets] = await db.query(
    'SELECT id FROM wallets WHERE user_id = ? ORDER BY id ASC',
    [userId]
  );

  let defaultWalletId;
  if (existingWallets.length === 0) {
    const [unlinkedSums] = await db.query(
      `SELECT 
         COALESCE(SUM(CASE WHEN COALESCE(t.type, c.type) = 'income' THEN t.amount ELSE 0 END), 0) as totalIn,
         COALESCE(SUM(CASE WHEN COALESCE(t.type, c.type) = 'expense' THEN t.amount ELSE 0 END), 0) as totalOut
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND t.wallet_id IS NULL`,
      [userId]
    );
    const initialBalance = Number(unlinkedSums[0].totalIn || 0) - Number(unlinkedSums[0].totalOut || 0);
    const [wRes] = await db.query(
      `INSERT INTO wallets (user_id, name, type, balance, color, icon) VALUES (?, 'Tiền mặt', 'cash', ?, '#10b981', 'banknote')`,
      [userId, initialBalance]
    );
    defaultWalletId = wRes.insertId;
  } else {
    defaultWalletId = existingWallets[0].id;
  }

  await db.query(
    'UPDATE transactions SET wallet_id = ? WHERE user_id = ? AND wallet_id IS NULL',
    [defaultWalletId, userId]
  );

  return defaultWalletId;
}

async function seedExtendedSampleData(db, userId, userName, userEmail) {
  const today = new Date().toISOString().split('T')[0];

  // Seed 1 nhóm mẫu nếu user chưa tham gia nhóm nào
  const [existingGroups] = await db.query(
    `SELECT COUNT(*) as count FROM finance_groups g
     LEFT JOIN group_members gm ON g.id = gm.group_id
     WHERE g.created_by = ? OR gm.user_id = ?`,
    [userId, userId]
  );

  if (existingGroups[0].count === 0) {
    const [gRes] = await db.query(
      `INSERT INTO finance_groups (name, description, fund_balance, created_by) VALUES (?, ?, ?, ?)`,
      ['Nhóm Du Lịch Đà Lạt', 'Quỹ chung và chia tiền ăn uống, di chuyển chuyến đi Đà Lạt 3N2Đ', 1500000, userId]
    );
    const groupId = gRes.insertId;

    const [m1] = await db.query(
      `INSERT INTO group_members (group_id, user_id, name, email, role) VALUES (?, ?, ?, ?, 'admin')`,
      [groupId, userId, userName || 'Bạn', userEmail]
    );
    const [m2] = await db.query(
      `INSERT INTO group_members (group_id, user_id, name, email, role) VALUES (?, NULL, ?, ?, 'member')`,
      [groupId, 'Minh Anh', 'minhanh@example.com']
    );
    const [m3] = await db.query(
      `INSERT INTO group_members (group_id, user_id, name, email, role) VALUES (?, NULL, ?, ?, 'member')`,
      [groupId, 'Tuấn Kiệt', 'tuankiet@example.com']
    );

    const memberIds = [m1.insertId, m2.insertId, m3.insertId];

    // Giao dịch 1: Đóng quỹ mỗi người 500k -> Tổng quỹ 1.500.000
    for (const mId of memberIds) {
      await db.query(
        `INSERT INTO group_expenses (group_id, paid_by_member_id, expense_type, split_type, amount, date, description)
         VALUES (?, ?, 'fund_in', 'none', 500000, ?, 'Đóng quỹ chuyến đi Đà Lạt')`,
        [groupId, mId, today]
      );
    }

    // Giao dịch 2: Bạn trả tiền Homestay 1.800.000 chia đều 3 người (mỗi người 600.000)
    const [e1] = await db.query(
      `INSERT INTO group_expenses (group_id, paid_by_member_id, expense_type, split_type, amount, date, description)
       VALUES (?, ?, 'split', 'equal', 1800000, ?, 'Đặt Homestay 2 đêm')`,
      [groupId, m1.insertId, today]
    );
    for (const mId of memberIds) {
      await db.query(
        `INSERT INTO group_expense_splits (expense_id, member_id, share_amount) VALUES (?, ?, ?)`,
        [e1.insertId, mId, 600000]
      );
    }

    // Giao dịch 3: Minh Anh trả tiền thuê xe máy 600.000 chia đều 3 người (mỗi người 200.000)
    const [e2] = await db.query(
      `INSERT INTO group_expenses (group_id, paid_by_member_id, expense_type, split_type, amount, date, description)
       VALUES (?, ?, 'split', 'equal', 600000, ?, 'Thuê xe máy & đổ xăng')`,
      [groupId, m2.insertId, today]
    );
    for (const mId of memberIds) {
      await db.query(
        `INSERT INTO group_expense_splits (expense_id, member_id, share_amount) VALUES (?, ?, ?)`,
        [e2.insertId, mId, 200000]
      );
    }
  }

  // Seed 1 dự án mẫu nếu user chưa có dự án nào
  const [existingProjects] = await db.query(
    `SELECT COUNT(*) as count FROM finance_projects WHERE user_id = ?`,
    [userId]
  );

  if (existingProjects[0].count === 0) {
    // Dự án mẫu 1: Thuần chi tiêu theo ngân sách cá nhân
    const [pRes1] = await db.query(
      `INSERT INTO finance_projects (user_id, name, client_name, description, status, total_budget, expected_revenue, start_date, end_date)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      [
        userId,
        'Setup & Decor Góc Làm Việc',
        'Cá nhân & Không gian sống',
        'Nâng cấp bàn ghế, màn hình và phụ kiện phục vụ học tập và làm việc tại nhà.',
        15000000,
        0,
        today,
        null
      ]
    );
    const p1Id = pRes1.insertId;

    const [b1] = await db.query(
      `INSERT INTO project_budgets (project_id, category_name, allocated_amount, color) VALUES (?, 'Bàn & Ghế công thái học', 7500000, '#3b82f6')`,
      [p1Id]
    );
    const [b2] = await db.query(
      `INSERT INTO project_budgets (project_id, category_name, allocated_amount, color) VALUES (?, 'Màn hình & Phụ kiện', 5500000, '#10b981')`,
      [p1Id]
    );
    const [b3] = await db.query(
      `INSERT INTO project_budgets (project_id, category_name, allocated_amount, color) VALUES (?, 'Đèn & Trang trí', 2000000, '#f59e0b')`,
      [p1Id]
    );

    await db.query(
      `INSERT INTO project_transactions (project_id, budget_id, type, amount, date, description, status)
       VALUES
       (?, ?, 'expense', 4200000, ?, 'Mua ghế công thái học', 'approved'),
       (?, ?, 'expense', 2400000, ?, 'Mua bàn gỗ làm việc 1m4', 'approved'),
       (?, ?, 'expense', 650000, ?, 'Mua đèn treo màn hình & cây xanh', 'approved')`,
      [
        p1Id, b1.insertId, today,
        p1Id, b1.insertId, today,
        p1Id, b3.insertId, today
      ]
    );

    // Dự án mẫu 2: Dự án cá nhân kiếm thêm (Freelance / Side Project)
    const [pRes2] = await db.query(
      `INSERT INTO finance_projects (user_id, name, client_name, description, status, total_budget, expected_revenue, start_date, end_date)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      [
        userId,
        'Làm Website Bán Hoa (Freelance)',
        'Dự án kiếm thêm',
        'Nhận thiết kế và triển khai website bán hàng cho người quen.',
        3000000,
        12000000,
        today,
        null
      ]
    );
    const p2Id = pRes2.insertId;

    const [fb1] = await db.query(
      `INSERT INTO project_budgets (project_id, category_name, allocated_amount, color) VALUES (?, 'Tên miền & Hosting', 1500000, '#3b82f6')`,
      [p2Id]
    );
    const [fb2] = await db.query(
      `INSERT INTO project_budgets (project_id, category_name, allocated_amount, color) VALUES (?, 'Theme & Công cụ AI', 1500000, '#8b5cf6')`,
      [p2Id]
    );

    await db.query(
      `INSERT INTO project_transactions (project_id, budget_id, type, amount, date, description, status)
       VALUES
       (?, NULL, 'income', 6000000, ?, 'Nhận đặt cọc đợt 1 (50%)', 'approved'),
       (?, ?, 'expense', 950000, ?, 'Mua tên miền .com và Hosting 1 năm', 'approved'),
       (?, ?, 'expense', 500000, ?, 'Mua gói công cụ thiết kế hỗ trợ', 'approved')`,
      [
        p2Id, today,
        p2Id, fb1.insertId, today,
        p2Id, fb2.insertId, today
      ]
    );
  }

  // Seed thêm các nguồn tiền mẫu (Bank, Ví điện tử, Thẻ tín dụng) nếu user mới chỉ có <= 1 ví
  const [userWallets] = await db.query('SELECT id FROM wallets WHERE user_id = ? ORDER BY id ASC', [userId]);
  if (userWallets.length <= 1) {
    await db.query(
      `INSERT INTO wallets (user_id, name, type, balance, credit_limit, statement_day, due_day, color, icon)
       VALUES
       (?, 'Techcombank', 'bank', 12500000, 0, NULL, NULL, '#3b82f6', 'landmark'),
       (?, 'Ví MoMo', 'e_wallet', 850000, 0, NULL, NULL, '#ec4899', 'smartphone'),
       (?, 'VPBank Visa', 'credit', 1800000, 20000000, 20, 5, '#8b5cf6', 'credit-card')`,
      [userId, userId, userId]
    );
  }

  // Seed ngân sách tháng hiện tại mẫu nếu chưa có
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curYear = now.getFullYear();
  const [existingBudgets] = await db.query('SELECT COUNT(*) as cnt FROM budgets WHERE user_id = ?', [userId]);
  if (existingBudgets[0].cnt === 0) {
    const [cats] = await db.query("SELECT id, name FROM categories WHERE type = 'expense'");
    const getExpId = (name) => cats.find((c) => c.name === name)?.id;
    const foodId = getExpId('Ăn uống');
    const billId = getExpId('Hóa đơn và dịch vụ định kỳ');
    const transportId = getExpId('Di chuyển và phương tiện');

    if (foodId) {
      await db.query(
        'INSERT IGNORE INTO budgets (user_id, category_id, amount_limit, month, year, alert_threshold) VALUES (?, ?, 4000000, ?, ?, 80)',
        [userId, foodId, curMonth, curYear]
      );
    }
    if (billId) {
      await db.query(
        'INSERT IGNORE INTO budgets (user_id, category_id, amount_limit, month, year, alert_threshold) VALUES (?, ?, 2500000, ?, ?, 80)',
        [userId, billId, curMonth, curYear]
      );
    }
    if (transportId) {
      await db.query(
        'INSERT IGNORE INTO budgets (user_id, category_id, amount_limit, month, year, alert_threshold) VALUES (?, ?, 1500000, ?, ?, 80)',
        [userId, transportId, curMonth, curYear]
      );
    }
  }

  // Seed giao dịch định kỳ mẫu nếu chưa có
  const [existingRecurring] = await db.query('SELECT COUNT(*) as cnt FROM recurring_transactions WHERE user_id = ?', [userId]);
  if (existingRecurring[0].cnt === 0) {
    const [walletsAfter] = await db.query('SELECT id FROM wallets WHERE user_id = ? ORDER BY id ASC', [userId]);
    const [cats] = await db.query("SELECT id, name FROM categories WHERE type = 'expense'");
    const homeId = cats.find((c) => c.name === 'Nhà ở và sinh hoạt')?.id;
    const billId = cats.find((c) => c.name === 'Hóa đơn và dịch vụ định kỳ')?.id;
    const firstWalletId = walletsAfter[0]?.id;

    if (firstWalletId && homeId) {
      const nextMonthDate = `${curYear}-${String(curMonth).padStart(2, '0')}-28`;
      await db.query(
        `INSERT INTO recurring_transactions (user_id, wallet_id, category_id, amount, frequency, day_of_month, next_run_date, description, is_active)
         VALUES (?, ?, ?, 3500000, 'monthly', 5, ?, 'Tiền thuê nhà hàng tháng', TRUE)`,
        [userId, firstWalletId, homeId, nextMonthDate]
      );
    }
    if (firstWalletId && billId) {
      const nextBillDate = `${curYear}-${String(curMonth).padStart(2, '0')}-25`;
      await db.query(
        `INSERT INTO recurring_transactions (user_id, wallet_id, category_id, amount, frequency, day_of_month, next_run_date, description, is_active)
         VALUES (?, ?, ?, 250000, 'monthly', 15, ?, 'Cước Internet WiFi tháng', TRUE)`,
        [userId, firstWalletId, billId, nextBillDate]
      );
    }
  }
}

module.exports = { ensureExtendedSchema, seedExtendedSampleData, ensureUserDefaultWallet };
