const jwt = require('jsonwebtoken');

const WEAK_DEFAULT_SECRETS = new Set([
  'finapp_super_secret_key_123',
  'finapp_super_secret_key_change_in_prod'
]);

const configuredSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';

if (!configuredSecret || WEAK_DEFAULT_SECRETS.has(configuredSecret)) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Cấu hình bảo mật thiếu hoặc yếu: Bắt buộc đặt biến môi trường JWT_SECRET mạnh khi chạy production.'
    );
  }
  console.warn(
    '[SECURITY WARNING] JWT_SECRET chưa được cấu hình hoặc đang dùng giá trị mặc định. Chỉ dùng cho môi trường dev!'
  );
}

const JWT_SECRET = configuredSecret || 'finapp_super_secret_key_123';

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Không tìm thấy Token xác thực' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ message: 'Token không hợp lệ hoặc đã hết hạn' });
    }
    req.user = user;
    next();
  });
};

module.exports = { authenticateToken, JWT_SECRET };
