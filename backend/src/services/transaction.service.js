const db = require('../../database');
const walletRepo = require('../repositories/wallet.repository');
const { computeWalletDelta } = require('./wallet.service');
const { ensureUserDefaultWallet } = require('../../schema');

class TransactionService {
  async createTransaction(userId, { category_id, wallet_id, amount, date, description }) {
    const numAmount = Number(amount);
    if (!category_id || !numAmount || numAmount <= 0 || !date) {
      const err = new Error('Vui lòng nhập đầy đủ danh mục, số tiền hợp lệ và ngày giao dịch');
      err.statusCode = 400;
      throw err;
    }

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const [cats] = await connection.query(
        'SELECT id, type FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)',
        [category_id, userId]
      );
      if (!cats.length) {
        const err = new Error('Danh mục không tồn tại');
        err.statusCode = 400;
        throw err;
      }
      const txType = cats[0].type;

      let targetWalletId = wallet_id;
      if (!targetWalletId) {
        targetWalletId = await ensureUserDefaultWallet(connection, userId);
      }

      const wallet = await walletRepo.findByIdAndUser(targetWalletId, userId, connection, true);
      if (!wallet) {
        const err = new Error('Nguồn tiền không tồn tại');
        err.statusCode = 404;
        throw err;
      }

      const [result] = await connection.query(
        `INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, date, description)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, wallet.id, category_id, txType, numAmount, date, description || '']
      );

      const delta = computeWalletDelta(wallet.type, txType, numAmount, 1);
      await walletRepo.updateBalanceDelta(wallet.id, delta, connection);

      await connection.commit();
      return { transactionId: result.insertId, walletId: wallet.id };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async deleteTransaction(userId, txId) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const [rows] = await connection.query(
        `SELECT t.*, c.type as cat_type
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE t.id = ? AND t.user_id = ?
         FOR UPDATE`,
        [txId, userId]
      );
      if (!rows.length) {
        const err = new Error('Giao dịch không tồn tại hoặc không có quyền xóa');
        err.statusCode = 404;
        throw err;
      }

      const tx = rows[0];
      const txType = tx.type || tx.cat_type || 'expense';

      if (txType === 'transfer') {
        // Hoàn tác chuyển tiền nội bộ
        const src = await walletRepo.findByIdAndUser(tx.wallet_id, userId, connection, true);
        const dst = await walletRepo.findByIdAndUser(tx.destination_wallet_id, userId, connection, true);
        const totalOut = Number(tx.amount) + Number(tx.transfer_fee || 0);

        if (src) {
          const reverseSrcDelta = src.type === 'credit' ? -totalOut : totalOut;
          await walletRepo.updateBalanceDelta(src.id, reverseSrcDelta, connection);
        }
        if (dst) {
          const reverseDstDelta = dst.type === 'credit' ? Number(tx.amount) : -Number(tx.amount);
          await walletRepo.updateBalanceDelta(dst.id, reverseDstDelta, connection);
        }
      } else if (tx.wallet_id) {
        const wallet = await walletRepo.findByIdAndUser(tx.wallet_id, userId, connection, true);
        if (wallet) {
          const reverseDelta = computeWalletDelta(wallet.type, txType, tx.amount, -1);
          await walletRepo.updateBalanceDelta(wallet.id, reverseDelta, connection);
        }
      }

      await connection.query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [txId, userId]);
      await connection.commit();
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
}

module.exports = new TransactionService();
