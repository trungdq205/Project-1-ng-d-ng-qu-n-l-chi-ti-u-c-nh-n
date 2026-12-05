const db = require('../../database');
const walletRepo = require('../repositories/wallet.repository');
const { ensureUserDefaultWallet } = require('../../schema');

function computeWalletDelta(walletType, txType, amount, sign = 1) {
  const num = Number(amount) || 0;
  if (walletType === 'credit') {
    // Với thẻ tín dụng: balance là dư nợ. Chi tiêu làm tăng dư nợ (+), thu/hoàn tiền làm giảm dư nợ (-)
    return (txType === 'expense' ? num : -num) * sign;
  }
  return (txType === 'income' ? num : -num) * sign;
}

function computeWalletMetrics(wallets) {
  let liquidCash = 0;
  let savingsTotal = 0;
  let totalDebt = 0;
  let totalCreditLimit = 0;

  for (const w of wallets) {
    const bal = Number(w.balance) || 0;
    const lim = Number(w.credit_limit) || 0;
    if (w.type === 'credit') {
      totalDebt += bal;
      totalCreditLimit += lim;
    } else if (w.type === 'savings') {
      savingsTotal += bal;
    } else {
      liquidCash += bal;
    }
  }

  const netWorth = liquidCash + savingsTotal - totalDebt;
  const creditUtilization = totalCreditLimit > 0 ? Math.round((totalDebt / totalCreditLimit) * 1000) / 10 : 0;

  return {
    liquidCash,
    savingsTotal,
    totalDebt,
    totalCreditLimit,
    creditUtilization,
    netWorth
  };
}

class WalletService {
  async listWalletsWithSummary(userId) {
    await ensureUserDefaultWallet(db, userId);
    const wallets = await walletRepo.findAllByUserId(userId);
    const summary = computeWalletMetrics(wallets);
    return { wallets, summary };
  }

  async createWallet(userId, payload) {
    if (!payload.name || !payload.name.trim()) {
      const err = new Error('Vui lòng nhập tên nguồn tiền');
      err.statusCode = 400;
      throw err;
    }
    const id = await walletRepo.create(userId, {
      ...payload,
      name: payload.name.trim()
    });
    return id;
  }

  async updateWallet(userId, walletId, payload) {
    const existing = await walletRepo.findByIdAndUser(walletId, userId);
    if (!existing) {
      const err = new Error('Không tìm thấy nguồn tiền');
      err.statusCode = 404;
      throw err;
    }
    await walletRepo.updateMetadata(walletId, userId, {
      name: payload.name !== undefined ? payload.name.trim() : existing.name,
      type: payload.type || existing.type,
      credit_limit: payload.credit_limit !== undefined ? payload.credit_limit : existing.credit_limit,
      statement_day: payload.statement_day !== undefined ? payload.statement_day : existing.statement_day,
      due_day: payload.due_day !== undefined ? payload.due_day : existing.due_day,
      color: payload.color || existing.color,
      icon: payload.icon || existing.icon
    });
  }

  async deleteWallet(userId, walletId) {
    const all = await walletRepo.findAllByUserId(userId);
    if (all.length <= 1) {
      const err = new Error('Bạn phải giữ lại ít nhất 1 nguồn tiền đang hoạt động');
      err.statusCode = 400;
      throw err;
    }
    const existing = all.find((w) => Number(w.id) === Number(walletId));
    if (!existing) {
      const err = new Error('Không tìm thấy nguồn tiền');
      err.statusCode = 404;
      throw err;
    }
    return walletRepo.deleteOrArchive(walletId, userId);
  }

  async transferBetweenWallets(userId, { source_wallet_id, destination_wallet_id, amount, transfer_fee = 0, date, description }) {
    const numAmount = Number(amount);
    const numFee = Number(transfer_fee) || 0;

    if (!source_wallet_id || !destination_wallet_id || numAmount <= 0) {
      const err = new Error('Vui lòng chọn ví nguồn, ví đích và số tiền hợp lệ');
      err.statusCode = 400;
      throw err;
    }
    if (Number(source_wallet_id) === Number(destination_wallet_id)) {
      const err = new Error('Ví nguồn và ví đích không thể trùng nhau');
      err.statusCode = 400;
      throw err;
    }

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      // Khóa cả 2 ví theo thứ tự id tăng dần để chống deadlock
      const firstId = Math.min(Number(source_wallet_id), Number(destination_wallet_id));
      const secondId = Math.max(Number(source_wallet_id), Number(destination_wallet_id));
      const wA = await walletRepo.findByIdAndUser(firstId, userId, connection, true);
      const wB = await walletRepo.findByIdAndUser(secondId, userId, connection, true);

      const sourceWallet = Number(source_wallet_id) === firstId ? wA : wB;
      const destWallet = Number(destination_wallet_id) === firstId ? wA : wB;

      if (!sourceWallet || !destWallet) {
        const err = new Error('Không tìm thấy ví nguồn hoặc ví đích');
        err.statusCode = 404;
        throw err;
      }

      const totalOut = numAmount + numFee;
      if (sourceWallet.type !== 'credit' && Number(sourceWallet.balance) < totalOut) {
        const err = new Error(`Số dư "${sourceWallet.name}" không đủ để chuyển ${totalOut.toLocaleString('vi-VN')} VNĐ`);
        err.statusCode = 400;
        throw err;
      }

      // Trừ ví nguồn (hoặc tăng dư nợ nếu chuyển từ thẻ tín dụng)
      const sourceDelta = sourceWallet.type === 'credit' ? totalOut : -totalOut;
      await walletRepo.updateBalanceDelta(sourceWallet.id, sourceDelta, connection);

      // Cộng ví đích (hoặc giảm dư nợ nếu chuyển vào trả thẻ tín dụng)
      const destDelta = destWallet.type === 'credit' ? -numAmount : numAmount;
      await walletRepo.updateBalanceDelta(destWallet.id, destDelta, connection);

      const txDate = date || new Date().toISOString().split('T')[0];
      const txDesc = (description && description.trim()) || `Chuyển từ ${sourceWallet.name} sang ${destWallet.name}`;

      const [txRes] = await connection.query(
        `INSERT INTO transactions (user_id, wallet_id, destination_wallet_id, category_id, type, amount, transfer_fee, date, description)
         VALUES (?, ?, ?, NULL, 'transfer', ?, ?, ?, ?)`,
        [userId, sourceWallet.id, destWallet.id, numAmount, numFee, txDate, txDesc]
      );

      await connection.commit();
      return { transactionId: txRes.insertId };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Kiểm kê & Điều chỉnh số dư ví khớp thực tế (tạo bút toán điều chỉnh)
   */
  async reconcileWallet(userId, walletId, actualBalance, note = '') {
    const targetBalance = Number(actualBalance);
    if (Number.isNaN(targetBalance)) {
      const err = new Error('Số dư thực tế không hợp lệ');
      err.statusCode = 400;
      throw err;
    }

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      const wallet = await walletRepo.findByIdAndUser(walletId, userId, connection, true);
      if (!wallet) {
        const err = new Error('Không tìm thấy nguồn tiền');
        err.statusCode = 404;
        throw err;
      }

      const diff = targetBalance - Number(wallet.balance);
      if (Math.abs(diff) < 1) {
        await connection.commit();
        return { adjusted: false, diff: 0 };
      }

      // Xác định loại bút toán điều chỉnh: nếu là credit thì tăng dư nợ = expense, giảm dư nợ = income
      let adjustType;
      if (wallet.type === 'credit') {
        adjustType = diff > 0 ? 'expense' : 'income';
      } else {
        adjustType = diff > 0 ? 'income' : 'expense';
      }

      const [cats] = await connection.query(
        'SELECT id FROM categories WHERE type = ? ORDER BY id DESC LIMIT 1',
        [adjustType]
      );
      const fallbackCatId = cats[0]?.id || null;
      const today = new Date().toISOString().split('T')[0];
      const desc = note.trim() || `Điều chỉnh kiểm kê số dư (${wallet.name})`;

      await walletRepo.setBalance(wallet.id, targetBalance, connection);
      await connection.query(
        `INSERT INTO transactions (user_id, wallet_id, category_id, type, amount, date, description)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, wallet.id, fallbackCatId, adjustType, Math.abs(diff), today, desc]
      );

      await connection.commit();
      return { adjusted: true, diff };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
}

module.exports = new WalletService();
module.exports.computeWalletDelta = computeWalletDelta;
module.exports.computeWalletMetrics = computeWalletMetrics;
