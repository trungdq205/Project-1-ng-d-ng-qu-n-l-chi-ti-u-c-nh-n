/**
 * Bộ giới hạn tần suất request (In-memory Sliding Window Rate Limiter)
 * Bảo vệ API Auth chống Brute-force và API AI chống spam quota.
 */
function createRateLimiter({ windowMs = 60_000, maxRequests = 60, message = 'Quá nhiều yêu cầu, vui lòng thử lại sau.' } = {}) {
  const hits = new Map();

  // Dọn dẹp định kỳ để tránh rò rỉ bộ nhớ
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const valid = timestamps.filter((t) => t > cutoff);
      if (valid.length === 0) hits.delete(key);
      else hits.set(key, valid);
    }
  }, Math.max(windowMs, 30_000));
  if (cleanupTimer.unref) cleanupTimer.unref();

  return (req, res, next) => {
    const clientIp = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const key = `${clientIp}:${req.baseUrl}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    const recent = (hits.get(key) || []).filter((t) => t > cutoff);
    if (recent.length >= maxRequests) {
      return res.status(429).json({ message });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

module.exports = { createRateLimiter };
