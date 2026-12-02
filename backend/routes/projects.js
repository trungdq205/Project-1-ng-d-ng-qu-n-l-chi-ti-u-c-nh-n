const express = require('express');
const router = express.Router();
const db = require('../database');
const { authenticateToken } = require('../middleware/auth');

const BUDGET_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];

// 1. Lấy danh sách dự án của người dùng kèm tổng hợp tài chính
router.get('/', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [projects] = await db.query(
      `SELECT p.*,
        COALESCE((SELECT SUM(pt.amount) FROM project_transactions pt WHERE pt.project_id = p.id AND pt.type = 'income' AND pt.status = 'approved'), 0) as total_income,
        COALESCE((SELECT SUM(pt.amount) FROM project_transactions pt WHERE pt.project_id = p.id AND pt.type = 'expense' AND pt.status = 'approved'), 0) as total_expense
       FROM finance_projects p
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC`,
      [userId]
    );

    const enriched = projects.map((p) => {
      const income = Number(p.total_income);
      const expense = Number(p.total_expense);
      const budget = Number(p.total_budget);
      return {
        ...p,
        total_budget: budget,
        expected_revenue: Number(p.expected_revenue),
        total_income: income,
        total_expense: expense,
        net_profit: income - expense,
        burn_rate: budget > 0 ? Math.round((expense / budget) * 1000) / 10 : 0
      };
    });

    res.json(enriched);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải danh sách dự án' });
  }
});

// 2. Tạo dự án mới (có thể kèm hạng mục ngân sách khởi tạo)
router.post('/', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const {
    name,
    client_name,
    description,
    status = 'active',
    total_budget = 0,
    expected_revenue = 0,
    start_date,
    end_date,
    budgets = []
  } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Vui lòng nhập tên dự án' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [pRes] = await connection.query(
      `INSERT INTO finance_projects (user_id, name, client_name, description, status, total_budget, expected_revenue, start_date, end_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        name.trim(),
        client_name || '',
        description || '',
        status,
        Number(total_budget) || 0,
        Number(expected_revenue) || 0,
        start_date || null,
        end_date || null
      ]
    );
    const projectId = pRes.insertId;

    if (Array.isArray(budgets) && budgets.length > 0) {
      for (let i = 0; i < budgets.length; i++) {
        const b = budgets[i];
        if (b && b.category_name && b.category_name.trim()) {
          await connection.query(
            'INSERT INTO project_budgets (project_id, category_name, allocated_amount, color) VALUES (?, ?, ?, ?)',
            [
              projectId,
              b.category_name.trim(),
              Number(b.allocated_amount) || 0,
              b.color || BUDGET_COLORS[i % BUDGET_COLORS.length]
            ]
          );
        }
      }
    }

    await connection.commit();
    res.status(201).json({ message: 'Tạo dự án thành công', projectId });
  } catch (error) {
    await connection.rollback();
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tạo dự án' });
  } finally {
    connection.release();
  }
});

// 3. Cập nhật thông tin hoặc trạng thái dự án
router.put('/:id', authenticateToken, async (req, res) => {
  const projectId = req.params.id;
  const userId = req.user.id;
  const { name, client_name, description, status, total_budget, expected_revenue, start_date, end_date } = req.body;

  try {
    const [existing] = await db.query('SELECT * FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!existing.length) {
      return res.status(404).json({ message: 'Không tìm thấy dự án' });
    }
    const cur = existing[0];

    await db.query(
      `UPDATE finance_projects
       SET name = ?, client_name = ?, description = ?, status = ?, total_budget = ?, expected_revenue = ?, start_date = ?, end_date = ?
       WHERE id = ? AND user_id = ?`,
      [
        name !== undefined ? name : cur.name,
        client_name !== undefined ? client_name : cur.client_name,
        description !== undefined ? description : cur.description,
        status !== undefined ? status : cur.status,
        total_budget !== undefined ? Number(total_budget) : cur.total_budget,
        expected_revenue !== undefined ? Number(expected_revenue) : cur.expected_revenue,
        start_date !== undefined ? (start_date || null) : cur.start_date,
        end_date !== undefined ? (end_date || null) : cur.end_date,
        projectId,
        userId
      ]
    );

    res.json({ message: 'Cập nhật dự án thành công' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi cập nhật dự án' });
  }
});

// 4. Xóa dự án
router.delete('/:id', authenticateToken, async (req, res) => {
  const projectId = req.params.id;
  const userId = req.user.id;
  try {
    const [result] = await db.query('DELETE FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Không tìm thấy dự án' });
    res.json({ message: 'Đã xóa dự án' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 5. Lấy chi tiết dự án (Ngân sách hạng mục, Giao dịch, Chỉ số ROI & Profit Margin)
router.get('/:id', authenticateToken, async (req, res) => {
  const projectId = req.params.id;
  const userId = req.user.id;

  try {
    const [projects] = await db.query('SELECT * FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!projects.length) {
      return res.status(404).json({ message: 'Không tìm thấy dự án' });
    }
    const project = projects[0];

    const [budgets] = await db.query(
      `SELECT pb.*,
        COALESCE((SELECT SUM(pt.amount) FROM project_transactions pt WHERE pt.budget_id = pb.id AND pt.type = 'expense' AND pt.status = 'approved'), 0) as spent_amount
       FROM project_budgets pb
       WHERE pb.project_id = ?
       ORDER BY pb.id ASC`,
      [projectId]
    );

    const [transactions] = await db.query(
      `SELECT pt.*, pb.category_name as budget_category_name, pb.color as budget_color
       FROM project_transactions pt
       LEFT JOIN project_budgets pb ON pt.budget_id = pb.id
       WHERE pt.project_id = ?
       ORDER BY pt.date DESC, pt.id DESC`,
      [projectId]
    );

    const approvedTx = transactions.filter((t) => t.status === 'approved');
    const totalIncome = approvedTx
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + Number(t.amount), 0);
    const totalExpense = approvedTx
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + Number(t.amount), 0);
    const pendingExpense = transactions
      .filter((t) => t.status === 'pending' && t.type === 'expense')
      .reduce((acc, t) => acc + Number(t.amount), 0);

    const totalBudget = Number(project.total_budget);
    const netProfit = totalIncome - totalExpense;
    const profitMargin = totalIncome > 0 ? Math.round((netProfit / totalIncome) * 1000) / 10 : 0;
    const roi = totalExpense > 0 ? Math.round((netProfit / totalExpense) * 1000) / 10 : 0;
    const burnRate = totalBudget > 0 ? Math.round((totalExpense / totalBudget) * 1000) / 10 : 0;

    const enrichedBudgets = budgets.map((b) => {
      const allocated = Number(b.allocated_amount);
      const spent = Number(b.spent_amount);
      return {
        ...b,
        allocated_amount: allocated,
        spent_amount: spent,
        remaining_amount: allocated - spent,
        utilization_rate: allocated > 0 ? Math.round((spent / allocated) * 1000) / 10 : 0
      };
    });

    res.json({
      project: {
        ...project,
        total_budget: totalBudget,
        expected_revenue: Number(project.expected_revenue)
      },
      budgets: enrichedBudgets,
      transactions,
      summary: {
        totalIncome,
        totalExpense,
        pendingExpense,
        netProfit,
        profitMargin,
        roi,
        burnRate,
        remainingBudget: totalBudget - totalExpense
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi lấy chi tiết dự án' });
  }
});

// 6. Thêm hạng mục ngân sách vào dự án
router.post('/:id/budgets', authenticateToken, async (req, res) => {
  const projectId = req.params.id;
  const userId = req.user.id;
  const { category_name, allocated_amount, color } = req.body;

  if (!category_name || !category_name.trim() || allocated_amount === undefined) {
    return res.status(400).json({ message: 'Vui lòng nhập tên hạng mục và hạn mức ngân sách' });
  }

  try {
    const [p] = await db.query('SELECT id FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!p.length) return res.status(404).json({ message: 'Không tìm thấy dự án' });

    const [countRows] = await db.query('SELECT COUNT(*) as cnt FROM project_budgets WHERE project_id = ?', [projectId]);
    const assignedColor = color || BUDGET_COLORS[countRows[0].cnt % BUDGET_COLORS.length];

    const [result] = await db.query(
      'INSERT INTO project_budgets (project_id, category_name, allocated_amount, color) VALUES (?, ?, ?, ?)',
      [projectId, category_name.trim(), Number(allocated_amount), assignedColor]
    );
    res.status(201).json({ message: 'Đã thêm hạng mục ngân sách', budgetId: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 7. Xóa hạng mục ngân sách
router.delete('/:id/budgets/:budgetId', authenticateToken, async (req, res) => {
  const { id: projectId, budgetId } = req.params;
  const userId = req.user.id;

  try {
    const [p] = await db.query('SELECT id FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!p.length) return res.status(404).json({ message: 'Không tìm thấy dự án' });

    await db.query('DELETE FROM project_budgets WHERE id = ? AND project_id = ?', [budgetId, projectId]);
    res.json({ message: 'Đã xóa hạng mục ngân sách' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 8. Thêm giao dịch Thu/Chi của dự án
router.post('/:id/transactions', authenticateToken, async (req, res) => {
  const projectId = req.params.id;
  const userId = req.user.id;
  const { budget_id, type = 'expense', amount, date, description, status = 'approved' } = req.body;

  if (!amount || Number(amount) <= 0 || !date || !description) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ số tiền, ngày và mô tả' });
  }

  try {
    const [p] = await db.query('SELECT id FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!p.length) return res.status(404).json({ message: 'Không tìm thấy dự án' });

    const [result] = await db.query(
      `INSERT INTO project_transactions (project_id, budget_id, type, amount, date, description, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [projectId, type === 'expense' && budget_id ? budget_id : null, type, Number(amount), date, description.trim(), status]
    );

    res.status(201).json({ message: 'Đã ghi nhận giao dịch dự án', transactionId: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 9. Duyệt hoặc đổi trạng thái giao dịch dự án
router.patch('/:id/transactions/:txId', authenticateToken, async (req, res) => {
  const { id: projectId, txId } = req.params;
  const userId = req.user.id;
  const { status } = req.body;

  if (!['approved', 'pending'].includes(status)) {
    return res.status(400).json({ message: 'Trạng thái không hợp lệ' });
  }

  try {
    const [p] = await db.query('SELECT id FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!p.length) return res.status(404).json({ message: 'Không tìm thấy dự án' });

    await db.query('UPDATE project_transactions SET status = ? WHERE id = ? AND project_id = ?', [status, txId, projectId]);
    res.json({ message: 'Đã cập nhật trạng thái giao dịch' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 10. Xóa giao dịch dự án
router.delete('/:id/transactions/:txId', authenticateToken, async (req, res) => {
  const { id: projectId, txId } = req.params;
  const userId = req.user.id;

  try {
    const [p] = await db.query('SELECT id FROM finance_projects WHERE id = ? AND user_id = ?', [projectId, userId]);
    if (!p.length) return res.status(404).json({ message: 'Không tìm thấy dự án' });

    await db.query('DELETE FROM project_transactions WHERE id = ? AND project_id = ?', [txId, projectId]);
    res.json({ message: 'Đã xóa giao dịch dự án' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

module.exports = router;
