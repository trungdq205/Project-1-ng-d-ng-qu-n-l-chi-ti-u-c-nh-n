const db = require('../../database');
const recurringRepo = require('../repositories/recurring.repository');
const walletRepo = require('../repositories/wallet.repository');
const { computeWalletDelta } = require('./wallet.service');

function addFrequencyToDate(dateStr, frequency) {
  const dt = new Date(dateStr);
  if (frequency === 'daily') dt.setDate(dt.getDate() + 1);
  else if (frequency === 'weekly') dt.setDate(dt.getDate() + 7);
  else if (frequency === 'yearly') dt.setFullYear(dt.getFullYear() + 1);
  else dt.setMonth(dt.getMonth() + 1);

  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

class RecurringService {
  async listRecurring(userId) {
    return recurringRepo.findAllByUserId(userId);
  }

  async createRecurring(userId, payload) {
    const { wallet_id, category_id, amount, frequency = 'monthly', next_run_date, description } = payload;
    if (!wallet_id || !category_id || !amount || Number(amount) <= 0 || !next_run_date) {
      const err = new Error('Vui lòng nhập đầy đủ nguồn tiền, danh mục, số tiền và ngày chạy');
      err.statusCode = 400;
      throw err;
    }
    const [catRows] = await db.query(
      'SELECT id FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?) LIMIT 1',
      [category_id, userId]
    );
    if (!catRows.length) {
      const err = new Error('Danh mục không tồn tại hoặc không thuộc quyền sử dụng của bạn');
      err.statusCode = 400;
      throw err;
    }
    const dayOfMonth = new Date(next_run_date).getDate();
    return recurringRepo.create(userId, {
      wallet_id,
      category_id,
      amount,
      frequency,
      day_of_month: dayOfMonth,
      next_run_date,
      description
    });
  }

  async executeDueRecurring(userId) {
    const todayStr = new Date().toISOString().split('T')[0];
    const connection = await db.getConnection();
    let executedCount = 0;

    try {
      await connection.beginTransaction();
      const dueList = await recurringRepo.findDueByUserId(userId, todayStr, connection);

      for (const item of dueList) {
        const wallet = await walletRepo.findByIdAndUser(item.wallet_id, userId, connection, true);
        if (!wallet) continue;

        const txType = item.category_type || 'expense';
        await connection.query(
          `INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, date, description)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            item.wallet_id,
            item.category_id,
            txType,
            item.amount,
            todayStr,
            item.description ? `[Định kỳ] ${item.description}` : '[Giao dịch định kỳ]'
          ]
        );

        const delta = computeWalletDelta(wallet.type, txType, item.amount, 1);
        await walletRepo.updateBalanceDelta(wallet.id, delta, connection);

        const nextDate = addFrequencyToDate(item.next_run_date, item.frequency);
        await recurringRepo.updateScheduleAfterRun(item.id, nextDate, todayStr, connection);
        executedCount++;
      }

      await connection.commit();
      return executedCount;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async runNow(userId, id) {
    const todayStr = new Date().toISOString().split('T')[0];
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();
      const item = await recurringRepo.findByIdAndUser(id, userId, connection);
      if (!item) {
        const err = new Error('Không tìm thấy lịch định kỳ');
        err.statusCode = 404;
        throw err;
      }

      const wallet = await walletRepo.findByIdAndUser(item.wallet_id, userId, connection, true);
      if (!wallet) {
        const err = new Error('Nguồn tiền gắn với lịch định kỳ không còn hoạt động');
        err.statusCode = 400;
        throw err;
      }

      const txType = item.category_type || 'expense';
      await connection.query(
        `INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, date, description)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          item.wallet_id,
          item.category_id,
          txType,
          item.amount,
          todayStr,
          item.description ? `[Định kỳ] ${item.description}` : '[Giao dịch định kỳ]'
        ]
      );

      const delta = computeWalletDelta(wallet.type, txType, item.amount, 1);
      await walletRepo.updateBalanceDelta(wallet.id, delta, connection);

      const nextDate = addFrequencyToDate(todayStr, item.frequency);
      await recurringRepo.updateScheduleAfterRun(item.id, nextDate, todayStr, connection);

      await connection.commit();
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async toggleActive(userId, id, isActive) {
    const ok = await recurringRepo.toggleActive(id, userId, isActive);
    if (!ok) {
      const err = new Error('Không tìm thấy lịch định kỳ');
      err.statusCode = 404;
      throw err;
    }
  }

  async deleteRecurring(userId, id) {
    const ok = await recurringRepo.delete(id, userId);
    if (!ok) {
      const err = new Error('Không tìm thấy lịch định kỳ');
      err.statusCode = 404;
      throw err;
    }
  }
}

module.exports = new RecurringService();
