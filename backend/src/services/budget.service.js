const budgetRepo = require('../repositories/budget.repository');

class BudgetService {
  async getMonthlyBudgets(userId, month, year) {
    const rows = await budgetRepo.findByMonth(userId, month, year);
    return rows.map((b) => {
      const limit = Number(b.amount_limit);
      const spent = Number(b.spent_amount);
      const percent = limit > 0 ? Math.round((spent / limit) * 1000) / 10 : 0;
      const threshold = Number(b.alert_threshold || 80);

      let alertStatus = 'ok';
      if (percent >= 100) alertStatus = 'exceeded';
      else if (percent >= threshold) alertStatus = 'warning';

      return {
        ...b,
        amount_limit: limit,
        spent_amount: spent,
        remaining_amount: limit - spent,
        percent,
        alertStatus
      };
    });
  }

  async saveBudget(userId, { category_id, amount_limit, month, year, alert_threshold = 80, monthly_budget_limit }) {
    if (!category_id || !amount_limit || Number(amount_limit) <= 0) {
      const err = new Error('Vui lòng chọn danh mục và hạn mức hợp lệ (> 0)');
      err.statusCode = 400;
      throw err;
    }

    const catOk = await budgetRepo.categoryExistsForUser(category_id, userId);
    if (!catOk) {
      const err = new Error('Danh mục không tồn tại hoặc không thuộc quyền sử dụng của bạn');
      err.statusCode = 400;
      throw err;
    }
    const now = new Date();
    const targetMonth = month ? Number(month) : now.getMonth() + 1;
    const targetYear = year ? Number(year) : now.getFullYear();

    const effectiveMonthlyLimit =
      monthly_budget_limit !== undefined
        ? Number(monthly_budget_limit)
        : await budgetRepo.getUserMonthlyBudgetLimit(userId);

    if (Number.isFinite(effectiveMonthlyLimit) && effectiveMonthlyLimit > 0) {
      const existingBudgets = await budgetRepo.findByMonth(userId, targetMonth, targetYear);
      const otherSum = existingBudgets
        .filter((b) => Number(b.category_id) !== Number(category_id))
        .reduce((acc, b) => acc + Number(b.amount_limit || 0), 0);
      const projectedTotal = otherSum + Number(amount_limit);

      if (projectedTotal > effectiveMonthlyLimit) {
        const remainingAllowed = Math.max(0, effectiveMonthlyLimit - otherSum);
        const err = new Error(
          `Tổng ngân sách các danh mục (${projectedTotal.toLocaleString('vi-VN')} VNĐ) vượt quá Hạn mức chi tiêu tháng (${effectiveMonthlyLimit.toLocaleString('vi-VN')} VNĐ). Tối đa còn lại có thể phân bổ: ${remainingAllowed.toLocaleString('vi-VN')} VNĐ.`
        );
        err.statusCode = 400;
        throw err;
      }
    }

    await budgetRepo.upsert(userId, {
      category_id,
      amount_limit,
      month: targetMonth,
      year: targetYear,
      alert_threshold
    });
  }

  async deleteBudget(userId, budgetId) {
    const ok = await budgetRepo.delete(budgetId, userId);
    if (!ok) {
      const err = new Error('Không tìm thấy ngân sách');
      err.statusCode = 404;
      throw err;
    }
  }
}

module.exports = new BudgetService();
