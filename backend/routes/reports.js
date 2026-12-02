const express = require('express');
const router = express.Router();
const db = require('../database');
const { authenticateToken } = require('../middleware/auth');

/**
 * Báo cáo / Thống kê chi tiết theo Tháng (?month=1..12&year=YYYY)
 */
router.get('/monthly', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const month = req.query.month ? parseInt(req.query.month, 10) : now.getMonth() + 1;
  const year = req.query.year ? parseInt(req.query.year, 10) : now.getFullYear();

  try {
    const [totals] = await db.query(
      `SELECT 
        SUM(CASE WHEN c.type = 'income' THEN t.amount ELSE 0 END) as totalIncome,
        SUM(CASE WHEN c.type = 'expense' THEN t.amount ELSE 0 END) as totalExpense,
        COUNT(*) as transactionCount
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND MONTH(t.date) = ? AND YEAR(t.date) = ?`,
      [userId, month, year]
    );

    const totalIncome = Number(totals[0].totalIncome || 0);
    const totalExpense = Number(totals[0].totalExpense || 0);
    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;
    const transactionCount = Number(totals[0].transactionCount || 0);

    const [expenseByCat] = await db.query(
      `SELECT c.name as name, SUM(t.amount) as amount, c.color
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND c.type = 'expense' AND MONTH(t.date) = ? AND YEAR(t.date) = ?
       GROUP BY c.id, c.name, c.color
       ORDER BY amount DESC`,
      [userId, month, year]
    );

    const [incomeByCat] = await db.query(
      `SELECT c.name as name, SUM(t.amount) as amount, c.color
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND c.type = 'income' AND MONTH(t.date) = ? AND YEAR(t.date) = ?
       GROUP BY c.id, c.name, c.color
       ORDER BY amount DESC`,
      [userId, month, year]
    );

    const [weeklyRaw] = await db.query(
      `SELECT 
        FLOOR((DAY(t.date) - 1) / 7) + 1 AS week,
        c.type,
        SUM(t.amount) as amount
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND MONTH(t.date) = ? AND YEAR(t.date) = ?
       GROUP BY week, c.type
       ORDER BY week ASC`,
      [userId, month, year]
    );

    const weeklyData = [
      { name: 'Tuần 1', income: 0, expense: 0 },
      { name: 'Tuần 2', income: 0, expense: 0 },
      { name: 'Tuần 3', income: 0, expense: 0 },
      { name: 'Tuần 4', income: 0, expense: 0 }
    ];
    weeklyRaw.forEach((row) => {
      const idx = Math.min(Number(row.week) - 1, 3);
      if (idx >= 0) {
        if (row.type === 'income') weeklyData[idx].income += Number(row.amount);
        if (row.type === 'expense') weeklyData[idx].expense += Number(row.amount);
      }
    });

    const topSpends = expenseByCat.slice(0, 3).map((item) => ({
      name: item.name,
      color: item.color,
      total: Number(item.amount)
    }));

    res.json({
      month,
      year,
      totalIncome,
      totalExpense,
      netSavings,
      savingsRate,
      transactionCount,
      expenseByCat,
      incomeByCat,
      weeklyData,
      topSpends
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải báo cáo tháng' });
  }
});

/**
 * Báo cáo / Thống kê chi tiết theo Năm (?year=YYYY)
 */
router.get('/yearly', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const year = req.query.year ? parseInt(req.query.year, 10) : new Date().getFullYear();

  try {
    const [totals] = await db.query(
      `SELECT 
        SUM(CASE WHEN c.type = 'income' THEN t.amount ELSE 0 END) as totalIncome,
        SUM(CASE WHEN c.type = 'expense' THEN t.amount ELSE 0 END) as totalExpense,
        COUNT(*) as transactionCount
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND YEAR(t.date) = ?`,
      [userId, year]
    );

    const totalIncome = Number(totals[0].totalIncome || 0);
    const totalExpense = Number(totals[0].totalExpense || 0);
    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;
    const transactionCount = Number(totals[0].transactionCount || 0);

    const [monthlyRaw] = await db.query(
      `SELECT 
        MONTH(t.date) as monthNum,
        SUM(CASE WHEN c.type = 'income' THEN t.amount ELSE 0 END) as totalIncome,
        SUM(CASE WHEN c.type = 'expense' THEN t.amount ELSE 0 END) as totalExpense
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND YEAR(t.date) = ?
       GROUP BY MONTH(t.date)
       ORDER BY monthNum ASC`,
      [userId, year]
    );

    const monthMap = {};
    monthlyRaw.forEach((r) => {
      monthMap[Number(r.monthNum)] = {
        Thu: Number(r.totalIncome || 0),
        Chi: Number(r.totalExpense || 0)
      };
    });

    let runningCumulative = 0;
    const monthlyBreakdown = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const Thu = monthMap[m]?.Thu || 0;
      const Chi = monthMap[m]?.Chi || 0;
      const TichLuy = Thu - Chi;
      runningCumulative += TichLuy;
      return {
        month: m,
        name: `T${m}`,
        Thu,
        Chi,
        TichLuy,
        Số_Dư: runningCumulative,
        savingsRate: Thu > 0 ? Math.round((TichLuy / Thu) * 100) : 0
      };
    });

    const [expenseByCat] = await db.query(
      `SELECT c.name as name, SUM(t.amount) as amount, c.color
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND c.type = 'expense' AND YEAR(t.date) = ?
       GROUP BY c.id, c.name, c.color
       ORDER BY amount DESC`,
      [userId, year]
    );

    const [incomeByCat] = await db.query(
      `SELECT c.name as name, SUM(t.amount) as amount, c.color
       FROM transactions t
       JOIN categories c ON t.category_id = c.id
       WHERE t.user_id = ? AND c.type = 'income' AND YEAR(t.date) = ?
       GROUP BY c.id, c.name, c.color
       ORDER BY amount DESC`,
      [userId, year]
    );

    const topSpends = expenseByCat.slice(0, 3).map((item) => ({
      name: item.name,
      color: item.color,
      total: Number(item.amount)
    }));

    const [yearRows] = await db.query(
      `SELECT DISTINCT YEAR(date) as y FROM transactions WHERE user_id = ? ORDER BY y DESC`,
      [userId]
    );
    const yearSet = new Set(yearRows.map((r) => Number(r.y)));
    yearSet.add(year);
    yearSet.add(new Date().getFullYear());
    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    res.json({
      year,
      totalIncome,
      totalExpense,
      netSavings,
      savingsRate,
      transactionCount,
      monthlyBreakdown,
      expenseByCat,
      incomeByCat,
      topSpends,
      availableYears
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải báo cáo năm' });
  }
});

module.exports = router;
