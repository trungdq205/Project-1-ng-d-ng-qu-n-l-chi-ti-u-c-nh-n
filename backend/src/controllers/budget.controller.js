const budgetService = require('../services/budget.service');
const { asyncHandler } = require('../middlewares/error.middleware');

exports.getBudgets = asyncHandler(async (req, res) => {
  const now = new Date();
  const month = req.query.month ? parseInt(req.query.month, 10) : now.getMonth() + 1;
  const year = req.query.year ? parseInt(req.query.year, 10) : now.getFullYear();
  const budgets = await budgetService.getMonthlyBudgets(req.user.id, month, year);
  res.json(budgets);
});

exports.upsertBudget = asyncHandler(async (req, res) => {
  await budgetService.saveBudget(req.user.id, req.body);
  res.status(201).json({ message: 'Đã lưu hạn mức ngân sách' });
});

exports.deleteBudget = asyncHandler(async (req, res) => {
  await budgetService.deleteBudget(req.user.id, req.params.id);
  res.json({ message: 'Đã xóa ngân sách' });
});
