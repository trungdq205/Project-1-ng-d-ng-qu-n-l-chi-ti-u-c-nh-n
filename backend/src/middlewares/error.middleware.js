/**
 * Wrapper bắt lỗi async controller chuyển về errorHandler tập trung
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Middleware xử lý lỗi tập trung cho Express
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const status = err.statusCode || 500;
  if (status >= 500) {
    console.error('[Server Error]', err);
  }
  res.status(status).json({
    message: err.message || 'Lỗi hệ thống nội bộ'
  });
};

module.exports = { asyncHandler, errorHandler };
