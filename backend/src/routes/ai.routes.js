const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../../middleware/auth');
const { createRateLimiter } = require('../middlewares/rateLimit.middleware');
const aiController = require('../controllers/ai.controller');

const aiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  message: 'Bạn đã gửi quá nhiều yêu cầu AI trong 1 phút. Vui lòng chờ giây lát.'
});

router.use(authenticateToken);
router.use(aiRateLimiter);

router.post('/chat', aiController.chat);
router.post('/parse-voice', aiController.parseVoice);
router.post('/ocr-receipt', aiController.ocrReceipt);

module.exports = router;
