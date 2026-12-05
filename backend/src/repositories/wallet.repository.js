const db = require('../../database');

class WalletRepository {
  async findAllByUserId(userId, conn = db) {
    const [rows] = await conn.query(
      'SELECT * FROM wallets WHERE user_id = ? AND is_active = TRUE ORDER BY id ASC',
      [userId]
    );
    return rows;
  }

  async findByIdAndUser(walletId, userId, conn = db, forUpdate = false) {
    const lockSql = forUpdate ? ' FOR UPDATE' : '';
    const [rows] = await conn.query(
      `SELECT * FROM wallets WHERE id = ? AND user_id = ? AND is_active = TRUE${lockSql}`,
      [walletId, userId]
    );
    return rows[0] || null;
  }

  async create(userId, data, conn = db) {
    const [res] = await conn.query(
      `INSERT INTO wallets (user_id, name, type, balance, credit_limit, statement_day, due_day, color, icon)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        data.name,
        data.type || 'cash',
        Number(data.balance) || 0,
        Number(data.credit_limit) || 0,
        data.statement_day || null,
        data.due_day || null,
        data.color || '#3b82f6',
        data.icon || 'wallet'
      ]
    );
    return res.insertId;
  }

  async updateMetadata(walletId, userId, data, conn = db) {
    await conn.query(
      `UPDATE wallets
       SET name = ?, type = ?, credit_limit = ?, statement_day = ?, due_day = ?, color = ?, icon = ?
       WHERE id = ? AND user_id = ?`,
      [
        data.name,
        data.type,
        Number(data.credit_limit) || 0,
        data.statement_day || null,
        data.due_day || null,
        data.color || '#3b82f6',
        data.icon || 'wallet',
        walletId,
        userId
      ]
    );
  }

  async updateBalanceDelta(walletId, delta, conn = db) {
    await conn.query('UPDATE wallets SET balance = balance + ? WHERE id = ?', [delta, walletId]);
  }

  async setBalance(walletId, newBalance, conn = db) {
    await conn.query('UPDATE wallets SET balance = ? WHERE id = ?', [newBalance, walletId]);
  }

  async countTransactions(walletId, conn = db) {
    const [rows] = await conn.query(
      'SELECT COUNT(*) as cnt FROM transactions WHERE wallet_id = ? OR destination_wallet_id = ?',
      [walletId, walletId]
    );
    return Number(rows[0].cnt || 0);
  }

  async deleteOrArchive(walletId, userId, conn = db) {
    const txCount = await this.countTransactions(walletId, conn);
    if (txCount > 0) {
      await conn.query('UPDATE wallets SET is_active = FALSE WHERE id = ? AND user_id = ?', [walletId, userId]);
      return 'archived';
    }
    await conn.query('DELETE FROM wallets WHERE id = ? AND user_id = ?', [walletId, userId]);
    return 'deleted';
  }
}

module.exports = new WalletRepository();
