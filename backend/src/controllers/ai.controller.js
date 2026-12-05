const aiService = require('../services/ai.service');
const { asyncHandler } = require('../middlewares/error.middleware');

exports.chat = asyncHandler(async (req, res) => {
  const { messages, month, year } = req.body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ message: 'Thiếu nội dung hội thoại' });
  }
  const result = await aiService.chatFinBot(req.user.id, { messages, month, year });
  res.json(result);
});

exports.parseVoice = asyncHandler(async (req, res) => {
  const { transcript, audioBase64, mimeType } = req.body;
  if (!transcript && !audioBase64) {
    return res.status(400).json({ message: 'Thiếu dữ liệu giọng nói hoặc văn bản' });
  }
  const result = await aiService.parseVoiceInput(req.user.id, { transcript, audioBase64, mimeType });
  res.json(result);
});

exports.ocrReceipt = asyncHandler(async (req, res) => {
  const { imageBase64, mimeType } = req.body;
  const result = await aiService.scanReceiptOCR(req.user.id, { imageBase64, mimeType });
  res.json(result);
});
