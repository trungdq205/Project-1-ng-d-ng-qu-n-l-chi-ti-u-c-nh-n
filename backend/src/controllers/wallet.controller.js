const walletService = require('../services/wallet.service');
const { asyncHandler } = require('../middlewares/error.middleware');

exports.getWallets = asyncHandler(async (req, res) => {
  const result = await walletService.listWalletsWithSummary(req.user.id);
  res.json(result);
});

exports.createWallet = asyncHandler(async (req, res) => {
  const walletId = await walletService.createWallet(req.user.id, req.body);
  res.status(201).json({ message: 'Tạo nguồn tiền thành công', walletId });
});

exports.updateWallet = asyncHandler(async (req, res) => {
  await walletService.updateWallet(req.user.id, req.params.id, req.body);
  res.json({ message: 'Cập nhật nguồn tiền thành công' });
});

exports.deleteWallet = asyncHandler(async (req, res) => {
  const status = await walletService.deleteWallet(req.user.id, req.params.id);
  res.json({ message: status === 'archived' ? 'Đã lưu trữ nguồn tiền (có giao dịch cũ)' : 'Đã xóa nguồn tiền' });
});

exports.transfer = asyncHandler(async (req, res) => {
  const result = await walletService.transferBetweenWallets(req.user.id, req.body);
  res.status(201).json({ message: 'Chuyển tiền nội bộ thành công', ...result });
});

exports.reconcile = asyncHandler(async (req, res) => {
  const { actual_balance, note } = req.body;
  const result = await walletService.reconcileWallet(req.user.id, req.params.id, actual_balance, note);
  res.json({ message: result.adjusted ? 'Đã điều chỉnh số dư khớp thực tế' : 'Số dư đã khớp sẵn', ...result });
});
