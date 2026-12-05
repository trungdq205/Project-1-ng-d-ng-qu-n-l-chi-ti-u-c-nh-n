const db = require('../../database');

class RecurringRepository {
  async findAllByUserId(userId, conn = db) {
    const [rows] = await conn.query(
      `SELECT r.*, c.name as category_name, c.type as category_type, c.color as category_color,
              w.name as wallet_name, w.type as wallet_type
       FROM recurring_transactions r
       JOIN categories c ON r.category_id = c.id
       JOIN wallets w ON r.wallet_id = w.id
       WHERE r.user_id = ?
       ORDER BY r.is_active DESC, r.next_run_date ASC`,
      [userId]
    );
    return rows;
  }

  async findDueByUserId(userId, todayStr, conn = db) {
    const [rows] = await conn.query(
      `SELECT r.*, c.type as category_type
       FROM recurring_transactions r
       JOIN categories c ON r.category_id = c.id
       WHERE r.user_id = ? AND r.is_active = TRUE AND r.next_run_date <= ?
       FOR UPDATE`,
      [userId, todayStr]
    );
    return rows;
  }

  async findByIdAndUser(id, userId, conn = db) {
    const [rows] = await conn.query(
      `SELECT r.*, c.type as category_type
       FROM recurring_transactions r
       JOIN categories c ON r.category_id = c.id
       WHERE r.id = ? AND r.user_id = ?`,
      [id, userId]
    );
    return rows[0] || null;
  }

  async create(userId, data, conn = db) {
    const [res] = await conn.query(
      `INSERT INTO recurring_transactions (user_id, wallet_id, category_id, amount, frequency, day_of_month, next_run_date, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [
        userId,
        data.wallet_id,
        data.category_id,
        Number(data.amount),
        data.frequency || 'monthly',
        data.day_of_month || null,
        data.next_run_date,
        data.description || ''
      ]
    );
    return res.insertId;
  }

  async updateScheduleAfterRun(id, nextRunDate, lastExecutedDate, conn = db) {
    await conn.query(
      'UPDATE recurring_transactions SET next_run_date = ?, last_executed_date = ? WHERE id = ?',
      [nextRunDate, lastExecutedDate, id]
    );
  }

  async toggleActive(id, userId, isActive, conn = db) {
    const [res] = await conn.query(
      'UPDATE recurring_transactions SET is_active = ? WHERE id = ? AND user_id = ?',
      [Boolean(isActive), id, userId]
    );
    return res.affectedRows > 0;
  }

  async delete(id, userId, conn = db) {
    const [res] = await conn.query('DELETE FROM recurring_transactions WHERE id = ? AND user_id = ?', [id, userId]);
    return res.affectedRows > 0;
  }
}

module.exports = new RecurringRepository();
