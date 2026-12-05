const express = require('express');
const router = express.Router();
const db = require('../database');
const { authenticateToken } = require('../middleware/auth');

/**
 * Kiểm tra quyền truy cập nhóm của user hiện tại
 */
async function checkGroupAccess(groupId, userId) {
  const [rows] = await db.query(
    `SELECT g.* FROM finance_groups g
     LEFT JOIN group_members gm ON g.id = gm.group_id AND gm.user_id = ?
     WHERE g.id = ? AND (g.created_by = ? OR gm.user_id = ?)
     LIMIT 1`,
    [userId, groupId, userId, userId]
  );
  return rows[0] || null;
}

/**
 * Lấy tập hợp ID thành viên thuộc đúng nhóm
 */
async function getGroupMemberIds(conn, groupId) {
  const [rows] = await conn.query('SELECT id FROM group_members WHERE group_id = ?', [groupId]);
  return new Set(rows.map((r) => Number(r.id)));
}

/**
 * Thuật toán tối ưu hóa công nợ (Greedy Min-Cash-Flow)
 */
function computeBalancesAndSettlements(members, expenses, splits, settlements) {
  const balanceMap = {};
  members.forEach((m) => {
    balanceMap[m.id] = {
      member_id: m.id,
      name: m.name,
      email: m.email,
      role: m.role,
      totalPaid: 0,
      totalShare: 0,
      fundContributed: 0,
      settledOut: 0,
      settledIn: 0,
      netBalance: 0
    };
  });

  expenses.forEach((exp) => {
    const amt = Number(exp.amount);
    if (exp.expense_type === 'split' && exp.paid_by_member_id && balanceMap[exp.paid_by_member_id]) {
      balanceMap[exp.paid_by_member_id].totalPaid += amt;
    } else if (exp.expense_type === 'fund_in' && exp.paid_by_member_id && balanceMap[exp.paid_by_member_id]) {
      balanceMap[exp.paid_by_member_id].fundContributed += amt;
    }
  });

  splits.forEach((sp) => {
    if (balanceMap[sp.member_id]) {
      balanceMap[sp.member_id].totalShare += Number(sp.share_amount);
    }
  });

  settlements.forEach((st) => {
    const amt = Number(st.amount);
    if (balanceMap[st.from_member_id]) balanceMap[st.from_member_id].settledOut += amt;
    if (balanceMap[st.to_member_id]) balanceMap[st.to_member_id].settledIn += amt;
  });

  const memberBalances = Object.values(balanceMap).map((b) => ({
    ...b,
    netBalance: Math.round((b.totalPaid - b.totalShare + b.settledOut - b.settledIn) * 100) / 100
  }));

  // Greedy Min-Cash-Flow để gợi ý thanh toán ít lượt chuyển nhất
  const debtors = memberBalances
    .filter((b) => b.netBalance < -1)
    .map((b) => ({ member_id: b.member_id, name: b.name, amount: Math.abs(b.netBalance) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = memberBalances
    .filter((b) => b.netBalance > 1)
    .map((b) => ({ member_id: b.member_id, name: b.name, amount: b.netBalance }))
    .sort((a, b) => b.amount - a.amount);

  const suggestedSettlements = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settleAmount = Math.round(Math.min(debtor.amount, creditor.amount));

    if (settleAmount > 0) {
      suggestedSettlements.push({
        from_member_id: debtor.member_id,
        from_name: debtor.name,
        to_member_id: creditor.member_id,
        to_name: creditor.name,
        amount: settleAmount
      });
    }

    debtor.amount -= settleAmount;
    creditor.amount -= settleAmount;
    if (debtor.amount <= 1) i++;
    if (creditor.amount <= 1) j++;
  }

  return { memberBalances, suggestedSettlements };
}

// 1. Lấy danh sách các nhóm của người dùng
router.get('/', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const [groups] = await db.query(
      `SELECT DISTINCT g.*,
        (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) as member_count,
        (SELECT COALESCE(SUM(ge.amount), 0) FROM group_expenses ge WHERE ge.group_id = g.id AND ge.expense_type IN ('split', 'fund_out')) as total_spent
       FROM finance_groups g
       LEFT JOIN group_members gm ON g.id = gm.group_id
       WHERE g.created_by = ? OR gm.user_id = ?
       ORDER BY g.created_at DESC`,
      [userId, userId]
    );
    res.json(groups);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tải danh sách nhóm' });
  }
});

// 2. Tạo nhóm mới
router.post('/', authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const { name, description, initial_members = [] } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Vui lòng nhập tên nhóm' });
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const [userRows] = await connection.query('SELECT id, name, email FROM users WHERE id = ?', [userId]);
    const creator = userRows[0];

    const [gRes] = await connection.query(
      'INSERT INTO finance_groups (name, description, fund_balance, created_by) VALUES (?, ?, 0, ?)',
      [name.trim(), description || '', userId]
    );
    const groupId = gRes.insertId;

    // Thêm người tạo làm admin
    await connection.query(
      'INSERT INTO group_members (group_id, user_id, name, email, role) VALUES (?, ?, ?, ?, ?)',
      [groupId, creator.id, creator.name, creator.email, 'admin']
    );

    // Thêm các thành viên ban đầu (nếu có)
    for (const mem of initial_members) {
      if (!mem || !mem.name || !mem.name.trim()) continue;
      let linkedUserId = null;
      if (mem.email && mem.email.trim()) {
        const [u] = await connection.query('SELECT id FROM users WHERE email = ?', [mem.email.trim()]);
        if (u.length > 0) linkedUserId = u[0].id;
      }
      await connection.query(
        'INSERT INTO group_members (group_id, user_id, name, email, role) VALUES (?, ?, ?, ?, ?)',
        [groupId, linkedUserId, mem.name.trim(), mem.email ? mem.email.trim() : null, 'member']
      );
    }

    await connection.commit();
    res.status(201).json({ message: 'Tạo nhóm thành công', groupId });
  } catch (error) {
    await connection.rollback();
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi tạo nhóm' });
  } finally {
    connection.release();
  }
});

// 3. Lấy chi tiết nhóm (Thành viên, Giao dịch, Công nợ tối ưu)
router.get('/:id', authenticateToken, async (req, res) => {
  const groupId = req.params.id;
  const userId = req.user.id;

  try {
    const group = await checkGroupAccess(groupId, userId);
    if (!group) {
      return res.status(404).json({ message: 'Không tìm thấy nhóm hoặc bạn không có quyền truy cập' });
    }

    const [members] = await db.query(
      'SELECT * FROM group_members WHERE group_id = ? ORDER BY role ASC, id ASC',
      [groupId]
    );

    const [expenses] = await db.query(
      `SELECT ge.*, gm.name as paid_by_name
       FROM group_expenses ge
       LEFT JOIN group_members gm ON ge.paid_by_member_id = gm.id
       WHERE ge.group_id = ?
       ORDER BY ge.date DESC, ge.id DESC`,
      [groupId]
    );

    const [splits] = await db.query(
      `SELECT ges.*, gm.name as member_name
       FROM group_expense_splits ges
       JOIN group_expenses ge ON ges.expense_id = ge.id
       JOIN group_members gm ON ges.member_id = gm.id
       WHERE ge.group_id = ?`,
      [groupId]
    );

    const [settlements] = await db.query(
      `SELECT gs.*, mf.name as from_name, mt.name as to_name
       FROM group_settlements gs
       JOIN group_members mf ON gs.from_member_id = mf.id
       JOIN group_members mt ON gs.to_member_id = mt.id
       WHERE gs.group_id = ?
       ORDER BY gs.date DESC, gs.id DESC`,
      [groupId]
    );

    // Gắn danh sách splits vào từng expense
    const expensesWithSplits = expenses.map((exp) => ({
      ...exp,
      splits: splits.filter((sp) => sp.expense_id === exp.id)
    }));

    const { memberBalances, suggestedSettlements } = computeBalancesAndSettlements(
      members,
      expenses,
      splits,
      settlements
    );

    const totalSplitSpent = expenses
      .filter((e) => e.expense_type === 'split')
      .reduce((acc, e) => acc + Number(e.amount), 0);

    const totalFundSpent = expenses
      .filter((e) => e.expense_type === 'fund_out')
      .reduce((acc, e) => acc + Number(e.amount), 0);

    const totalFundIn = expenses
      .filter((e) => e.expense_type === 'fund_in')
      .reduce((acc, e) => acc + Number(e.amount), 0);

    res.json({
      group,
      members,
      expenses: expensesWithSplits,
      settlements,
      memberBalances,
      suggestedSettlements,
      summary: {
        fundBalance: Number(group.fund_balance),
        totalFundIn,
        totalFundSpent,
        totalSplitSpent,
        totalGroupExpense: totalSplitSpent + totalFundSpent
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server khi lấy chi tiết nhóm' });
  }
});

// 4. Xóa nhóm
router.delete('/:id', authenticateToken, async (req, res) => {
  const groupId = req.params.id;
  const userId = req.user.id;
  try {
    const [result] = await db.query(
      'DELETE FROM finance_groups WHERE id = ? AND created_by = ?',
      [groupId, userId]
    );
    if (result.affectedRows === 0) {
      return res.status(403).json({ message: 'Chỉ người tạo nhóm mới có quyền xóa nhóm' });
    }
    res.json({ message: 'Đã xóa nhóm' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 5. Thêm thành viên vào nhóm
router.post('/:id/members', authenticateToken, async (req, res) => {
  const groupId = req.params.id;
  const userId = req.user.id;
  const { name, email } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ message: 'Vui lòng nhập tên thành viên' });
  }

  try {
    const group = await checkGroupAccess(groupId, userId);
    if (!group) return res.status(404).json({ message: 'Không tìm thấy nhóm' });

    let linkedUserId = null;
    if (email && email.trim()) {
      const [u] = await db.query('SELECT id FROM users WHERE email = ?', [email.trim()]);
      if (u.length > 0) linkedUserId = u[0].id;
    }

    const [result] = await db.query(
      'INSERT INTO group_members (group_id, user_id, name, email, role) VALUES (?, ?, ?, ?, ?)',
      [groupId, linkedUserId, name.trim(), email ? email.trim() : null, 'member']
    );

    res.status(201).json({ message: 'Đã thêm thành viên', memberId: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 6. Xóa thành viên khỏi nhóm
router.delete('/:id/members/:memberId', authenticateToken, async (req, res) => {
  const { id: groupId, memberId } = req.params;
  const userId = req.user.id;

  try {
    const group = await checkGroupAccess(groupId, userId);
    if (!group) return res.status(404).json({ message: 'Không tìm thấy nhóm' });

    const [member] = await db.query('SELECT role FROM group_members WHERE id = ? AND group_id = ?', [memberId, groupId]);
    if (!member.length) return res.status(404).json({ message: 'Không tìm thấy thành viên' });
    if (member[0].role === 'admin') {
      return res.status(400).json({ message: 'Không thể xóa trưởng nhóm' });
    }

    const [[paidRef]] = await db.query(
      'SELECT id FROM group_expenses WHERE group_id = ? AND paid_by_member_id = ? LIMIT 1',
      [groupId, memberId]
    );
    const [[splitRef]] = await db.query(
      `SELECT gs.id FROM group_expense_splits gs
       JOIN group_expenses ge ON gs.expense_id = ge.id
       WHERE ge.group_id = ? AND gs.member_id = ? LIMIT 1`,
      [groupId, memberId]
    );
    const [[settleRef]] = await db.query(
      'SELECT id FROM group_settlements WHERE group_id = ? AND (from_member_id = ? OR to_member_id = ?) LIMIT 1',
      [groupId, memberId, memberId]
    );

    if (paidRef || splitRef || settleRef) {
      return res.status(400).json({
        message: 'Không thể xóa thành viên đã có giao dịch chi tiêu, chia tiền hoặc thanh toán công nợ trong nhóm'
      });
    }

    await db.query('DELETE FROM group_members WHERE id = ? AND group_id = ?', [memberId, groupId]);
    res.json({ message: 'Đã xóa thành viên' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

// 7. Thêm giao dịch nhóm (Chia tiền / Đóng quỹ / Chi từ quỹ)
router.post('/:id/expenses', authenticateToken, async (req, res) => {
  const groupId = req.params.id;
  const userId = req.user.id;
  const {
    expense_type = 'split', // 'split' | 'fund_in' | 'fund_out'
    split_type = 'equal',   // 'equal' | 'custom' | 'none'
    paid_by_member_id,
    amount,
    date,
    description,
    participants = [] // [{ member_id, share_amount? }] hoặc [member_id]
  } = req.body;

  if (!amount || Number(amount) <= 0 || !date || !description) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ số tiền, ngày và mô tả' });
  }

  const numAmount = Number(amount);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [groupRows] = await connection.query(
      'SELECT * FROM finance_groups WHERE id = ? FOR UPDATE',
      [groupId]
    );
    if (!groupRows.length) {
      throw new Error('Không tìm thấy nhóm');
    }

    const group = groupRows[0];
    const hasAccess = await checkGroupAccess(groupId, userId);
    if (!hasAccess) {
      throw new Error('Bạn không có quyền truy cập nhóm này');
    }

    const memberIds = await getGroupMemberIds(connection, groupId);
    if (paid_by_member_id && !memberIds.has(Number(paid_by_member_id))) {
      throw new Error('Thành viên thanh toán không thuộc nhóm này');
    }

    if (expense_type === 'fund_in') {
      if (!paid_by_member_id) throw new Error('Vui lòng chọn thành viên đóng quỹ');
      await connection.query(
        'UPDATE finance_groups SET fund_balance = fund_balance + ? WHERE id = ?',
        [numAmount, groupId]
      );
      const [expRes] = await connection.query(
        `INSERT INTO group_expenses (group_id, paid_by_member_id, expense_type, split_type, amount, date, description)
         VALUES (?, ?, 'fund_in', 'none', ?, ?, ?)`,
        [groupId, paid_by_member_id, numAmount, date, description]
      );
      await connection.commit();
      return res.status(201).json({ message: 'Đã ghi nhận đóng quỹ nhóm', expenseId: expRes.insertId });
    }

    if (expense_type === 'fund_out') {
      if (Number(group.fund_balance) < numAmount) {
        throw new Error('Số dư quỹ chung không đủ để thực hiện khoản chi này');
      }
      await connection.query(
        'UPDATE finance_groups SET fund_balance = fund_balance - ? WHERE id = ?',
        [numAmount, groupId]
      );
      const [expRes] = await connection.query(
        `INSERT INTO group_expenses (group_id, paid_by_member_id, expense_type, split_type, amount, date, description)
         VALUES (?, ?, 'fund_out', 'none', ?, ?, ?)`,
        [groupId, paid_by_member_id || null, numAmount, date, description]
      );
      await connection.commit();
      return res.status(201).json({ message: 'Đã ghi nhận chi từ quỹ chung', expenseId: expRes.insertId });
    }

    // Mặc định: expense_type === 'split'
    if (!paid_by_member_id) throw new Error('Vui lòng chọn người thanh toán');
    if (!participants || participants.length === 0) {
      throw new Error('Vui lòng chọn ít nhất 1 thành viên tham gia chia tiền');
    }
    for (const p of participants) {
      const mId = typeof p === 'object' ? p.member_id : p;
      if (!memberIds.has(Number(mId))) {
        throw new Error('Có thành viên tham gia chia tiền không thuộc nhóm này');
      }
    }

    const [expRes] = await connection.query(
      `INSERT INTO group_expenses (group_id, paid_by_member_id, expense_type, split_type, amount, date, description)
       VALUES (?, ?, 'split', ?, ?, ?, ?)`,
      [groupId, paid_by_member_id, split_type, numAmount, date, description]
    );
    const expenseId = expRes.insertId;

    if (split_type === 'equal') {
      const count = participants.length;
      const baseShare = Math.floor((numAmount / count) * 100) / 100;
      let remainder = Math.round((numAmount - baseShare * count) * 100) / 100;

      for (let idx = 0; idx < participants.length; idx++) {
        const mId = typeof participants[idx] === 'object' ? participants[idx].member_id : participants[idx];
        const share = idx === 0 ? Math.round((baseShare + remainder) * 100) / 100 : baseShare;
        await connection.query(
          'INSERT INTO group_expense_splits (expense_id, member_id, share_amount) VALUES (?, ?, ?)',
          [expenseId, mId, share]
        );
      }
    } else {
      // Custom split: kiểm tra tổng chia khớp với tổng tiền
      const totalCustom = participants.reduce((acc, p) => acc + Number(p.share_amount || 0), 0);
      if (Math.abs(totalCustom - numAmount) > 10) {
        throw new Error('Tổng số tiền chia cho các thành viên phải bằng tổng số tiền chi tiêu');
      }
      for (const p of participants) {
        if (Number(p.share_amount) > 0) {
          await connection.query(
            'INSERT INTO group_expense_splits (expense_id, member_id, share_amount) VALUES (?, ?, ?)',
            [expenseId, p.member_id, Number(p.share_amount)]
          );
        }
      }
    }

    await connection.commit();
    res.status(201).json({ message: 'Đã thêm khoản chi tiêu nhóm', expenseId });
  } catch (error) {
    await connection.rollback();
    console.error(error);
    res.status(400).json({ message: error.message || 'Lỗi khi thêm giao dịch nhóm' });
  } finally {
    connection.release();
  }
});

// 8. Xóa giao dịch nhóm (hoàn tác quỹ chung nếu là fund_in / fund_out)
router.delete('/:id/expenses/:expenseId', authenticateToken, async (req, res) => {
  const { id: groupId, expenseId } = req.params;
  const userId = req.user.id;
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const hasAccess = await checkGroupAccess(groupId, userId);
    if (!hasAccess) throw new Error('Bạn không có quyền thao tác nhóm này');

    const [groupRows] = await connection.query(
      'SELECT fund_balance FROM finance_groups WHERE id = ? FOR UPDATE',
      [groupId]
    );
    if (!groupRows.length) throw new Error('Không tìm thấy nhóm');

    const [expRows] = await connection.query(
      'SELECT * FROM group_expenses WHERE id = ? AND group_id = ?',
      [expenseId, groupId]
    );
    if (!expRows.length) throw new Error('Giao dịch không tồn tại');

    const exp = expRows[0];
    if (exp.expense_type === 'fund_in') {
      if (Number(groupRows[0].fund_balance) < Number(exp.amount)) {
        throw new Error('Không thể xóa khoản đóng quỹ này vì quỹ chung đã được chi tiêu vượt phần số dư còn lại');
      }
      await connection.query(
        'UPDATE finance_groups SET fund_balance = fund_balance - ? WHERE id = ?',
        [exp.amount, groupId]
      );
    } else if (exp.expense_type === 'fund_out') {
      await connection.query(
        'UPDATE finance_groups SET fund_balance = fund_balance + ? WHERE id = ?',
        [exp.amount, groupId]
      );
    }

    await connection.query('DELETE FROM group_expenses WHERE id = ?', [expenseId]);
    await connection.commit();
    res.json({ message: 'Đã xóa giao dịch nhóm' });
  } catch (error) {
    await connection.rollback();
    res.status(400).json({ message: error.message || 'Lỗi khi xóa giao dịch' });
  } finally {
    connection.release();
  }
});

// 9. Ghi nhận thanh toán công nợ giữa 2 thành viên
router.post('/:id/settlements', authenticateToken, async (req, res) => {
  const groupId = req.params.id;
  const userId = req.user.id;
  const { from_member_id, to_member_id, amount, date, note } = req.body;

  if (!from_member_id || !to_member_id || !amount || Number(amount) <= 0) {
    return res.status(400).json({ message: 'Thông tin thanh toán nợ không hợp lệ' });
  }
  if (Number(from_member_id) === Number(to_member_id)) {
    return res.status(400).json({ message: 'Người trả và người nhận không thể trùng nhau' });
  }

  try {
    const group = await checkGroupAccess(groupId, userId);
    if (!group) return res.status(404).json({ message: 'Không tìm thấy nhóm' });

    const memberIds = await getGroupMemberIds(db, groupId);
    if (!memberIds.has(Number(from_member_id)) || !memberIds.has(Number(to_member_id))) {
      return res.status(400).json({ message: 'Thành viên thanh toán công nợ không thuộc nhóm này' });
    }

    const txDate = date || new Date().toISOString().split('T')[0];
    const [result] = await db.query(
      'INSERT INTO group_settlements (group_id, from_member_id, to_member_id, amount, date, note) VALUES (?, ?, ?, ?, ?, ?)',
      [groupId, from_member_id, to_member_id, Number(amount), txDate, note || 'Thanh toán công nợ nhóm']
    );

    res.status(201).json({ message: 'Đã ghi nhận thanh toán công nợ', settlementId: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Lỗi server' });
  }
});

module.exports = router;
