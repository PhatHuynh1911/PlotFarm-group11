const jwt = require('jsonwebtoken');

const { jwtSecret } = require('../config/security');
const { sql, getPool } = require('../config/db');

const authenticate = async (req, res, next) => {
  const authorization = req.headers.authorization || '';

  if (!authorization.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để tiếp tục' });
  }

  try {
    req.user = jwt.verify(authorization.slice(7), jwtSecret, { algorithms: ['HS256'] });
    if (!Number.isInteger(req.user.sub) || req.user.sub <= 0 || !['khach_hang', 'nong_dan', 'quan_tri'].includes(req.user.role)) throw new Error('Invalid claims');
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });
  }
  try {
    const pool = await getPool();
    const result = await pool.request().input('id', sql.Int, req.user.sub)
      .query('SELECT vai_tro, trang_thai FROM NguoiDung WHERE ma_nguoi_dung=@id');
    const user = result.recordset[0];
    if (!user || user.trang_thai !== 'hoat_dong' || user.vai_tro !== req.user.role) {
      return res.status(401).json({ success: false, message: 'Tài khoản đã thay đổi hoặc bị khóa. Vui lòng đăng nhập lại.' });
    }
    return next();
  } catch {
    return res.status(503).json({ success: false, message: 'Không thể xác minh tài khoản. Vui lòng thử lại.' });
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập tài nguyên này' });
  }
  return next();
};

const requireSelfOrAdmin = (req, res, next) => {
  const requestedUserId = Number(req.params.userId);
  if (req.user.role === 'quan_tri' || req.user.sub === requestedUserId) {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Bạn chỉ có thể xem dữ liệu của chính mình' });
};

module.exports = { authenticate, authorize, requireSelfOrAdmin };
