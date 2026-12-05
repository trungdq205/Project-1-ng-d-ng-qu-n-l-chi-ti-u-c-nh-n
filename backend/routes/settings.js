const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('../database');
const { authenticateToken } = require('../middleware/auth');

const VALID_HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const VALID_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ==========================================
// 1. CÀI ĐẶT DANH MỤC (THÊM / XÓA DANH MỤC)
// ==========================================

router.get('/categories', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [rows] = await db.query(
      `SELECT c.id, c.user_id, c.name, c.type, c.color,
              (c.user_id IS NULL) as is_default,
              (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id AND t.user_id = ?) as tx_count
       FROM categories c
       WHERE c.user_id IS NULL OR c.user_id = ?
       ORDER BY (c.user_id IS NOT NULL) ASC, c.type ASC, c.id ASC`,
      [userId, userId]
    );
    res.json(rows.map((r) => ({ ...r, is_default: Boolean(r.is_default), tx_count: Number(r.tx_count || 0) })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải danh sách danh mục' });
  }
});

router.post('/categories', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const { name, type = 'expense', color = '#3b82f6' } = req.body;

  const cleanName = String(name || '').trim();
  if (!cleanName || cleanName.length > 100) {
    return res.status(400).json({ message: 'Vui lòng nhập tên danh mục hợp lệ (tối đa 100 ký tự)' });
  }
  if (!['income', 'expense'].includes(type)) {
    return res.status(400).json({ message: 'Loại danh mục phải là income hoặc expense' });
  }
  const cleanColor = VALID_HEX_COLOR.test(String(color || '')) ? color : '#3b82f6';

  try {
    const [existing] = await db.query(
      `SELECT id FROM categories
       WHERE (user_id IS NULL OR user_id = ?) AND LOWER(name) = LOWER(?) AND type = ?
       LIMIT 1`,
      [userId, cleanName, type]
    );
    if (existing.length > 0) {
      return res.status(400).json({ message: 'Danh mục này đã tồn tại' });
    }

    const [result] = await db.query(
      'INSERT INTO categories (user_id, name, type, color) VALUES (?, ?, ?, ?)',
      [userId, cleanName, type, cleanColor]
    );

    res.status(201).json({
      message: 'Đã thêm danh mục mới',
      category: {
        id: result.insertId,
        user_id: userId,
        name: cleanName,
        type,
        color: cleanColor,
        is_default: false,
        tx_count: 0
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi thêm danh mục' });
  }
});

router.delete('/categories/:id', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const categoryId = req.params.id;

  try {
    const [rows] = await db.query('SELECT id, user_id, name FROM categories WHERE id = ?', [categoryId]);
    if (!rows.length) {
      return res.status(404).json({ message: 'Không tìm thấy danh mục' });
    }
    const cat = rows[0];
    if (cat.user_id === null) {
      return res.status(400).json({ message: 'Không thể xóa danh mục mặc định của hệ thống' });
    }
    if (Number(cat.user_id) !== Number(userId)) {
      return res.status(403).json({ message: 'Bạn không có quyền xóa danh mục này' });
    }

    const [[txRef]] = await db.query('SELECT id FROM transactions WHERE category_id = ? LIMIT 1', [categoryId]);
    const [[budgetRef]] = await db.query('SELECT id FROM budgets WHERE category_id = ? LIMIT 1', [categoryId]);
    const [[recRef]] = await db.query('SELECT id FROM recurring_transactions WHERE category_id = ? LIMIT 1', [categoryId]);

    if (txRef || budgetRef || recRef) {
      return res.status(400).json({
        message: 'Danh mục đang được sử dụng trong giao dịch, ngân sách hoặc lịch định kỳ. Vui lòng xóa/chuyển các mục liên quan trước khi xóa danh mục.'
      });
    }

    await db.query('DELETE FROM categories WHERE id = ? AND user_id = ?', [categoryId, userId]);
    res.json({ message: 'Đã xóa danh mục' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi xóa danh mục' });
  }
});

// ==========================================
// 2. CHIA SẺ DỮ LIỆU CHO NGƯỜI KHÁC & XUẤT DỮ LIỆU
// ==========================================

router.get('/shares', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [userRows] = await db.query('SELECT email FROM users WHERE id = ?', [userId]);
    const myEmail = userRows[0]?.email || '';

    const [outgoing] = await db.query(
      `SELECT ds.id, ds.recipient_email, ds.scope, ds.note, ds.share_token, ds.status, ds.created_at,
              u.name as recipient_name
       FROM data_shares ds
       LEFT JOIN users u ON ds.recipient_user_id = u.id
       WHERE ds.owner_user_id = ?
       ORDER BY ds.created_at DESC`,
      [userId]
    );

    const [incoming] = await db.query(
      `SELECT ds.id, ds.owner_user_id, ds.scope, ds.note, ds.status, ds.created_at,
              u.name as owner_name, u.email as owner_email
       FROM data_shares ds
       JOIN users u ON ds.owner_user_id = u.id
       WHERE ds.status = 'active'
         AND (ds.recipient_user_id = ? OR LOWER(ds.recipient_email) = LOWER(?))
       ORDER BY ds.created_at DESC`,
      [userId, myEmail]
    );

    res.json({ outgoing, incoming });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải danh sách chia sẻ' });
  }
});

router.post('/shares', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const { recipient_email, scope = 'summary', note = '' } = req.body;
  const cleanEmail = String(recipient_email || '').trim().toLowerCase();

  if (!VALID_EMAIL.test(cleanEmail)) {
    return res.status(400).json({ message: 'Địa chỉ email người nhận không hợp lệ' });
  }
  if (!['summary', 'transactions', 'all'].includes(scope)) {
    return res.status(400).json({ message: 'Phạm vi chia sẻ không hợp lệ' });
  }

  try {
    const [ownerRows] = await db.query('SELECT email FROM users WHERE id = ?', [userId]);
    if (ownerRows[0]?.email?.toLowerCase() === cleanEmail) {
      return res.status(400).json({ message: 'Không thể chia sẻ dữ liệu với chính tài khoản của bạn' });
    }

    const [dup] = await db.query(
      `SELECT id FROM data_shares
       WHERE owner_user_id = ? AND LOWER(recipient_email) = ? AND status = 'active'
       LIMIT 1`,
      [userId, cleanEmail]
    );
    if (dup.length > 0) {
      return res.status(400).json({ message: 'Bạn đã chia sẻ dữ liệu với email này rồi (đang hoạt động)' });
    }

    const [recipientRows] = await db.query('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [cleanEmail]);
    const recipientUserId = recipientRows.length ? recipientRows[0].id : null;
    const shareToken = crypto.randomBytes(16).toString('hex');

    const [result] = await db.query(
      `INSERT INTO data_shares (owner_user_id, recipient_email, recipient_user_id, scope, note, share_token, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [userId, cleanEmail, recipientUserId, scope, String(note || '').trim().slice(0, 255) || null, shareToken]
    );

    res.status(201).json({
      message: recipientUserId
        ? 'Đã chia sẻ dữ liệu tới tài khoản người nhận trong FinApp'
        : 'Đã tạo chia sẻ dữ liệu (người nhận sẽ thấy ngay khi đăng ký bằng email này)',
      shareId: result.insertId,
      shareToken
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi chia sẻ dữ liệu' });
  }
});

router.patch('/shares/:id/revoke', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [resUpdate] = await db.query(
      `UPDATE data_shares SET status = 'revoked' WHERE id = ? AND owner_user_id = ?`,
      [req.params.id, userId]
    );
    if (resUpdate.affectedRows === 0) {
      return res.status(404).json({ message: 'Không tìm thấy chia sẻ' });
    }
    res.json({ message: 'Đã thu hồi quyền chia sẻ dữ liệu' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

router.delete('/shares/:id', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [resDel] = await db.query(
      'DELETE FROM data_shares WHERE id = ? AND owner_user_id = ?',
      [req.params.id, userId]
    );
    if (resDel.affectedRows === 0) {
      return res.status(404).json({ message: 'Không tìm thấy chia sẻ' });
    }
    res.json({ message: 'Đã xóa bản ghi chia sẻ' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

router.get('/shares/incoming/:id/data', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [userRows] = await db.query('SELECT email FROM users WHERE id = ?', [userId]);
    const myEmail = userRows[0]?.email || '';

    const [shares] = await db.query(
      `SELECT ds.*, u.name as owner_name, u.email as owner_email
       FROM data_shares ds
       JOIN users u ON ds.owner_user_id = u.id
       WHERE ds.id = ? AND ds.status = 'active'
         AND (ds.recipient_user_id = ? OR LOWER(ds.recipient_email) = LOWER(?))
       LIMIT 1`,
      [req.params.id, userId, myEmail]
    );
    if (!shares.length) {
      return res.status(404).json({ message: 'Không tìm thấy dữ liệu chia sẻ hoặc đã bị thu hồi' });
    }

    const share = shares[0];
    const ownerId = share.owner_user_id;
    const now = new Date();
    const month = req.query.month ? parseInt(req.query.month, 10) : now.getMonth() + 1;
    const year = req.query.year ? parseInt(req.query.year, 10) : now.getFullYear();

    let summary = null;
    if (share.scope === 'summary' || share.scope === 'all') {
      const [totals] = await db.query(
        `SELECT COALESCE(t.type, c.type) as txType, SUM(t.amount) as total
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE t.user_id = ? AND MONTH(t.date) = ? AND YEAR(t.date) = ?
           AND COALESCE(t.type, c.type) IN ('income', 'expense')
         GROUP BY txType`,
        [ownerId, month, year]
      );
      let totalIncome = 0;
      let totalExpense = 0;
      totals.forEach((r) => {
        if (r.txType === 'income') totalIncome += Number(r.total);
        if (r.txType === 'expense') totalExpense += Number(r.total);
      });
      summary = {
        month,
        year,
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense
      };
    }

    let transactions = [];
    if (share.scope === 'transactions' || share.scope === 'all') {
      const [txRows] = await db.query(
        `SELECT t.id, t.amount, t.date, t.description,
                COALESCE(c.name, 'Chuyển tiền nội bộ') as category_name,
                COALESCE(t.type, c.type) as type
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
         WHERE t.user_id = ? AND MONTH(t.date) = ? AND YEAR(t.date) = ?
         ORDER BY t.date DESC, t.id DESC
         LIMIT 50`,
        [ownerId, month, year]
      );
      transactions = txRows;
    }

    res.json({
      share: {
        id: share.id,
        owner_name: share.owner_name,
        owner_email: share.owner_email,
        scope: share.scope,
        note: share.note
      },
      summary,
      transactions
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi xem dữ liệu chia sẻ' });
  }
});

router.get('/export', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const now = new Date();
  const month = req.query.month ? parseInt(req.query.month, 10) : now.getMonth() + 1;
  const year = req.query.year ? parseInt(req.query.year, 10) : now.getFullYear();

  try {
    const [transactions] = await db.query(
      `SELECT t.date, COALESCE(c.name, 'Chuyển tiền nội bộ') as category,
              COALESCE(t.type, c.type) as type, t.amount, COALESCE(w.name, '') as wallet,
              COALESCE(t.description, '') as description
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       LEFT JOIN wallets w ON t.wallet_id = w.id
       WHERE t.user_id = ? AND MONTH(t.date) = ? AND YEAR(t.date) = ?
       ORDER BY t.date DESC, t.id DESC`,
      [userId, month, year]
    );

    res.json({ month, year, exportedAt: new Date().toISOString(), transactions });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi xuất dữ liệu' });
  }
});

// ==========================================
// 3. LỜI NHẮC NHỞ (REMINDERS)
// ==========================================

router.get('/reminders', authenticateToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM user_reminders WHERE user_id = ? ORDER BY is_enabled DESC, reminder_time ASC, id DESC',
      [req.user.id]
    );
    res.json(rows.map((r) => ({ ...r, is_enabled: Boolean(r.is_enabled) })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải lời nhắc nhở' });
  }
});

router.post('/reminders', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const {
    title,
    reminder_type = 'custom',
    reminder_time = '20:00',
    repeat_rule = 'daily',
    note = ''
  } = req.body;

  const cleanTitle = String(title || '').trim();
  if (!cleanTitle || cleanTitle.length > 150) {
    return res.status(400).json({ message: 'Vui lòng nhập tiêu đề lời nhắc (tối đa 150 ký tự)' });
  }
  if (!['daily_log', 'bill', 'budget', 'custom'].includes(reminder_type)) {
    return res.status(400).json({ message: 'Loại nhắc nhở không hợp lệ' });
  }
  if (!['daily', 'weekly', 'monthly', 'once'].includes(repeat_rule)) {
    return res.status(400).json({ message: 'Chu kỳ nhắc nhở không hợp lệ' });
  }
  const cleanTime = /^\d{2}:\d{2}$/.test(String(reminder_time)) ? reminder_time : '20:00';

  try {
    const [result] = await db.query(
      `INSERT INTO user_reminders (user_id, title, reminder_type, reminder_time, repeat_rule, is_enabled, note)
       VALUES (?, ?, ?, ?, ?, TRUE, ?)`,
      [userId, cleanTitle, reminder_type, cleanTime, repeat_rule, String(note || '').trim().slice(0, 255) || null]
    );

    res.status(201).json({
      message: 'Đã tạo lời nhắc nhở',
      id: result.insertId
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tạo lời nhắc' });
  }
});

router.patch('/reminders/:id/toggle', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const { is_enabled } = req.body;
  try {
    const [result] = await db.query(
      'UPDATE user_reminders SET is_enabled = ? WHERE id = ? AND user_id = ?',
      [Boolean(is_enabled), req.params.id, userId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Không tìm thấy lời nhắc nhở' });
    }
    res.json({ message: 'Đã cập nhật trạng thái lời nhắc' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

router.delete('/reminders/:id', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [result] = await db.query(
      'DELETE FROM user_reminders WHERE id = ? AND user_id = ?',
      [req.params.id, userId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Không tìm thấy lời nhắc nhở' });
    }
    res.json({ message: 'Đã xóa lời nhắc nhở' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// ==========================================
// 4. PHẢN HỒI NGƯỜI DÙNG (FEEDBACK)
// ==========================================

router.get('/feedback', authenticateToken, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, category, rating, subject, message, status, created_at FROM user_feedback WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
      [req.user.id]
    );
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải phản hồi' });
  }
});

router.post('/feedback', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const { category = 'feature', rating = 5, subject, message } = req.body;

  const cleanSubject = String(subject || '').trim();
  const cleanMessage = String(message || '').trim();
  const numRating = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));

  if (!cleanSubject || !cleanMessage) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ tiêu đề và nội dung phản hồi' });
  }
  if (!['bug', 'feature', 'ui', 'other'].includes(category)) {
    return res.status(400).json({ message: 'Phân loại phản hồi không hợp lệ' });
  }

  try {
    const [result] = await db.query(
      `INSERT INTO user_feedback (user_id, category, rating, subject, message, status)
       VALUES (?, ?, ?, ?, ?, 'submitted')`,
      [userId, category, numRating, cleanSubject.slice(0, 150), cleanMessage]
    );
    res.status(201).json({
      message: 'Cảm ơn bạn! Phản hồi đã được ghi nhận.',
      id: result.insertId
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi gửi phản hồi' });
  }
});

module.exports = router;
