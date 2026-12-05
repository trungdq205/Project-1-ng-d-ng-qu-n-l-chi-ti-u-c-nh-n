const db = require('../../database');

class BudgetRepository {
  async findByMonth(userId, month, year, conn = db) {
    const [rows] = await conn.query(
      `SELECT b.id, b.category_id, b.amount_limit, b.month, b.year, b.alert_threshold,
              c.name as category_name, c.color as category_color,
              COALESCE((
                SELECT SUM(t.amount)
                FROM transactions t
                WHERE t.user_id = b.user_id
                  AND t.category_id = b.category_id
                  AND COALESCE(t.type, 'expense') = 'expense'
                  AND MONTH(t.date) = b.month
                  AND YEAR(t.date) = b.year
              ), 0) as spent_amount
       FROM budgets b
       JOIN categories c ON b.category_id = c.id
       WHERE b.user_id = ? AND b.month = ? AND b.year = ?
       ORDER BY (spent_amount / NULLIF(b.amount_limit, 0)) DESC, c.name ASC`,
      [userId, month, year]
    );
    return rows;
  }

  async upsert(userId, { category_id, amount_limit, month, year, alert_threshold = 80 }, conn = db) {
    await conn.query(
      `INSERT INTO budgets (user_id, category_id, amount_limit, month, year, alert_threshold)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE amount_limit = VALUES(amount_limit), alert_threshold = VALUES(alert_threshold)`,
      [userId, category_id, Number(amount_limit), month, year, alert_threshold]
    );
  }

  async delete(budgetId, userId, conn = db) {
    const [res] = await conn.query('DELETE FROM budgets WHERE id = ? AND user_id = ?', [budgetId, userId]);
    return res.affectedRows > 0;
  }

  async getUserMonthlyBudgetLimit(userId, conn = db) {
    const [rows] = await conn.query('SELECT monthly_budget_limit FROM users WHERE id = ?', [userId]);
    if (!rows.length) return 10000000;
    return Number(rows[0].monthly_budget_limit ?? 10000000);
  }

  async categoryExistsForUser(categoryId, userId, conn = db) {
    const [rows] = await conn.query(
      'SELECT id FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?) LIMIT 1',
      [categoryId, userId]
    );
    return rows.length > 0;
  }
}

module.exports = new BudgetRepository();
