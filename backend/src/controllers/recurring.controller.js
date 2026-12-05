const recurringService = require('../services/recurring.service');
const { asyncHandler } = require('../middlewares/error.middleware');

exports.getRecurring = asyncHandler(async (req, res) => {
  const items = await recurringService.listRecurring(req.user.id);
  res.json(items);
});

exports.createRecurring = asyncHandler(async (req, res) => {
  const id = await recurringService.createRecurring(req.user.id, req.body);
  res.status(201).json({ message: 'Đã tạo lịch giao dịch định kỳ', id });
});

exports.runDue = asyncHandler(async (req, res) => {
  const count = await recurringService.executeDueRecurring(req.user.id);
  res.json({ message: `Đã thực thi ${count} giao dịch đến hạn`, count });
});

exports.runNow = asyncHandler(async (req, res) => {
  await recurringService.runNow(req.user.id, req.params.id);
  res.json({ message: 'Đã ghi nhận giao dịch định kỳ ngay lập tức' });
});

exports.toggleActive = asyncHandler(async (req, res) => {
  await recurringService.toggleActive(req.user.id, req.params.id, req.body.is_active);
  res.json({ message: 'Đã cập nhật trạng thái lịch định kỳ' });
});

exports.deleteRecurring = asyncHandler(async (req, res) => {
  await recurringService.deleteRecurring(req.user.id, req.params.id);
  res.json({ message: 'Đã xóa lịch định kỳ' });
});
