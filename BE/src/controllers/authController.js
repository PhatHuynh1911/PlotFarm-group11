const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { sql, getPool } = require('../config/db');
const { jwtSecret } = require('../config/security');

const publicUser = (user) => ({
    id: user.ma_nguoi_dung,
    name: user.ho_va_ten,
    email: user.email,
    role: user.vai_tro,
    phone: user.so_dien_thoai,
    avatar: user.anh_dai_dien
});

const createToken = (user) => {
    return jwt.sign(
        { sub: user.ma_nguoi_dung, role: user.vai_tro },
        jwtSecret,
        { expiresIn: '8h', algorithm: 'HS256' }
    );
};

const login = async (req, res) => {
    try {
        const { email, password } = req.body || {};
        if (typeof email !== 'string' || !email.trim() || email.length > 150 || typeof password !== 'string' || !password || password.length > 200) {
            return res.status(400).json({ success: false, message: 'Vui lòng nhập email và mật khẩu' });
        }

        const pool = await getPool();
        const result = await pool.request()
            .input('email', sql.VarChar(150), email.trim().toLowerCase())
            .query(`SELECT TOP 1 * FROM NguoiDung WHERE email = @email`);
        const user = result.recordset[0];

        const passwordMatches = user && (
            (typeof user.mat_khau === 'string' && user.mat_khau.startsWith('$2'))
                ? await bcrypt.compare(password, user.mat_khau)
                : user.mat_khau === password
        );

        if (!user || user.trang_thai !== 'hoat_dong' || !passwordMatches) {
            return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' });
        }

        if (!user.mat_khau.startsWith('$2')) {
            const hash = await bcrypt.hash(password, 10);
            await pool.request().input('id', sql.Int, user.ma_nguoi_dung)
                .input('old', sql.VarChar(100), user.mat_khau).input('hash', sql.VarChar(100), hash)
                .query('UPDATE NguoiDung SET mat_khau=@hash WHERE ma_nguoi_dung=@id AND mat_khau=@old');
        }
        const token = createToken(user);
        return res.json({
            success: true,
            data: { ...publicUser(user), user: publicUser(user), token }
        });
    } catch (error) {
        console.error('Lỗi đăng nhập:', error);
        return res.status(500).json({ success: false, message: 'Không thể kết nối cơ sở dữ liệu' });
    }
};

const register = async (req, res) => {
    try {
        const { name, email, password, role = 'khach_hang' } = req.body || {};
        if (typeof name !== 'string' || !name.trim() || name.length > 100 || typeof email !== 'string' || email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || typeof password !== 'string' || password.length < 6 || password.length > 72 || !['khach_hang', 'nong_dan'].includes(role)) {
            return res.status(400).json({ success: false, message: 'Họ tên, email và mật khẩu tối thiểu 6 ký tự là bắt buộc' });
        }

        const pool = await getPool();
        const passwordHash = await bcrypt.hash(password, 10);
        const result = await pool.request()
            .input('name', sql.NVarChar(100), name.trim())
            .input('email', sql.VarChar(150), email.trim().toLowerCase())
            .input('password', sql.VarChar(100), passwordHash)
            .input('role', sql.VarChar(20), role)
            .query(`
                INSERT INTO NguoiDung (ho_va_ten, email, mat_khau, vai_tro, trang_thai)
                OUTPUT INSERTED.ma_nguoi_dung, INSERTED.ho_va_ten, INSERTED.email, INSERTED.vai_tro, INSERTED.so_dien_thoai, INSERTED.anh_dai_dien
                VALUES (@name, @email, @password, @role, 'hoat_dong')
            `);

        const user = result.recordset[0];
        const token = createToken(user);
        return res.status(201).json({
            success: true,
            data: { ...publicUser(user), user: publicUser(user), token }
        });
    } catch (error) {
        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ success: false, message: 'Email này đã được đăng ký' });
        }
        console.error('Lỗi đăng ký:', error);
        return res.status(500).json({ success: false, message: 'Không thể tạo tài khoản' });
    }
};

// Demo reset flow: production should send this code through email/SMS instead of returning it.
const forgotPassword = async (req, res) => {
    if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, message: 'Chức năng gửi mã đặt lại mật khẩu chưa được cấu hình. Vui lòng liên hệ nông trại.' });
    }
    try {
        const email = String(req.body?.email || '').trim().toLowerCase();
        if (!email) return res.status(400).json({ success: false, message: 'Vui lòng nhập email' });

        const pool = await getPool();
        const userResult = await pool.request().input('email', sql.VarChar(150), email)
            .query(`SELECT ma_nguoi_dung FROM NguoiDung WHERE email = @email AND trang_thai = 'hoat_dong'`);
        const user = userResult.recordset[0];
        const message = 'Nếu email tồn tại, mã đặt lại mật khẩu đã được tạo. Mã có hiệu lực trong 10 phút.';
        if (!user) return res.json({ success: true, message });

        const resetCode = crypto.randomInt(100000, 1000000).toString();
        const codeHash = await bcrypt.hash(resetCode, 10);
        await pool.request()
            .input('userId', sql.Int, user.ma_nguoi_dung)
            .input('codeHash', sql.VarChar(100), codeHash)
            .query(`
                UPDATE dbo.YeuCauDatLaiMatKhau SET da_su_dung = 1 WHERE ma_nguoi_dung = @userId AND da_su_dung = 0;
                INSERT INTO dbo.YeuCauDatLaiMatKhau (ma_nguoi_dung, ma_code_hash, ngay_het_han)
                VALUES (@userId, @codeHash, DATEADD(minute, 10, SYSDATETIME()));
            `);

        const data = process.env.NODE_ENV === 'production' ? undefined : { demoCode: resetCode };
        return res.json({ success: true, message, ...(data ? { data } : {}) });
    } catch (error) {
        console.error('Lỗi tạo yêu cầu đặt lại mật khẩu:', error);
        return res.status(500).json({ success: false, message: 'Không thể tạo yêu cầu đặt lại mật khẩu' });
    }
};

const resetPassword = async (req, res) => {
    const { email: rawEmail, code, newPassword } = req.body || {};
    const email = String(rawEmail || '').trim().toLowerCase();
    if (!email || !/^\d{6}$/.test(String(code || '')) || String(newPassword || '').length < 6) {
        return res.status(400).json({ success: false, message: 'Email, mã 6 số và mật khẩu mới tối thiểu 6 ký tự là bắt buộc' });
    }

    let transaction;
    try {
        const pool = await getPool();
        transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);
        const result = await request.input('email', sql.VarChar(150), email).query(`
            SELECT TOP 1 u.ma_nguoi_dung, y.ma_yeu_cau, y.ma_code_hash
            FROM NguoiDung u
            JOIN dbo.YeuCauDatLaiMatKhau y ON y.ma_nguoi_dung = u.ma_nguoi_dung
            WHERE u.email = @email AND u.trang_thai = 'hoat_dong'
              AND y.da_su_dung = 0 AND y.ngay_het_han >= SYSDATETIME()
            ORDER BY y.ngay_tao DESC
        `);
        const resetRequest = result.recordset[0];
        if (!resetRequest || !(await bcrypt.compare(String(code), resetRequest.ma_code_hash))) {
            await transaction.rollback();
            return res.status(400).json({ success: false, message: 'Mã xác nhận không đúng hoặc đã hết hạn' });
        }

        const passwordHash = await bcrypt.hash(String(newPassword), 10);
        await new sql.Request(transaction).input('userId', sql.Int, resetRequest.ma_nguoi_dung).input('password', sql.VarChar(100), passwordHash)
            .query(`UPDATE NguoiDung SET mat_khau = @password, ngay_cap_nhat = SYSDATETIME() WHERE ma_nguoi_dung = @userId`);
        await new sql.Request(transaction).input('requestId', sql.Int, resetRequest.ma_yeu_cau)
            .query(`UPDATE dbo.YeuCauDatLaiMatKhau SET da_su_dung = 1, ngay_su_dung = SYSDATETIME() WHERE ma_yeu_cau = @requestId`);
        await transaction.commit();
        return res.json({ success: true, message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.' });
    } catch (error) {
        try { if (transaction) await transaction.rollback(); } catch (_) {}
        console.error('Lỗi đặt lại mật khẩu:', error);
        return res.status(500).json({ success: false, message: 'Không thể đặt lại mật khẩu' });
    }
};

const changePassword = async (req, res) => {
    try {
        const userId = Number(req.user?.sub);
        const { currentPassword, newPassword } = req.body || {};
        if (!userId) return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ' });
        if (!currentPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
            return res.status(400).json({ success: false, message: 'Nhập mật khẩu hiện tại và mật khẩu mới tối thiểu 6 ký tự' });
        }
        if (currentPassword === newPassword) {
            return res.status(400).json({ success: false, message: 'Mật khẩu mới phải khác mật khẩu hiện tại' });
        }

        const pool = await getPool();
        const result = await pool.request().input('userId', sql.Int, userId)
            .query('SELECT mat_khau FROM NguoiDung WHERE ma_nguoi_dung = @userId AND trang_thai = \'hoat_dong\'');
        const user = result.recordset[0];
        const passwordMatches = user && (user.mat_khau.startsWith('$2')
            ? await bcrypt.compare(currentPassword, user.mat_khau)
            : user.mat_khau === currentPassword);
        if (!passwordMatches) {
            return res.status(400).json({ success: false, message: 'Mật khẩu hiện tại không đúng' });
        }

        const passwordHash = await bcrypt.hash(newPassword, 10);
        await pool.request().input('userId', sql.Int, userId).input('password', sql.VarChar(100), passwordHash)
            .query('UPDATE NguoiDung SET mat_khau = @password, ngay_cap_nhat = SYSDATETIME() WHERE ma_nguoi_dung = @userId');
        return res.json({ success: true, message: 'Đổi mật khẩu thành công. Vui lòng dùng mật khẩu mới ở lần đăng nhập sau.' });
    } catch (error) {
        console.error('Lỗi đổi mật khẩu:', error);
        return res.status(500).json({ success: false, message: 'Không thể đổi mật khẩu' });
    }
};

const getMe = async (req, res) => {
    try {
        const userId = req.user?.sub || req.query.userId || req.params.id;
        if (!userId) {
            return res.status(400).json({ success: false, message: 'Vui lòng cung cấp userId' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('userId', sql.Int, Number(userId))
            .query(`SELECT ma_nguoi_dung, ho_va_ten, email, vai_tro, so_dien_thoai, anh_dai_dien, trang_thai FROM NguoiDung WHERE ma_nguoi_dung = @userId`);
        const user = result.recordset[0];
        if (!user) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
        }
        return res.json({ success: true, data: publicUser(user) });
    } catch (error) {
        console.error('Lỗi lấy thông tin cá nhân:', error);
        return res.status(500).json({ success: false, message: 'Lỗi server nội bộ' });
    }
};

const updateMe = async (req, res) => {
    try {
        const userId = req.user?.sub;
        const { name, email, phone } = req.body || {};

        if (!userId) {
            return res.status(401).json({ success: false, message: 'Phiên đăng nhập không hợp lệ' });
        }

        const nextName = String(name || '').trim();
        const nextEmail = String(email || '').trim().toLowerCase();
        const nextPhone = phone == null || phone === '' ? null : String(phone).trim();

        if (!nextName || !nextEmail) {
            return res.status(400).json({ success: false, message: 'Họ tên và email không được để trống' });
        }

        const pool = await getPool();
        const duplicate = await pool.request()
            .input('email', sql.VarChar(150), nextEmail)
            .input('userId', sql.Int, Number(userId))
            .query(`SELECT ma_nguoi_dung FROM NguoiDung WHERE email = @email AND ma_nguoi_dung <> @userId`);

        if (duplicate.recordset.length > 0) {
            return res.status(409).json({ success: false, message: 'Email này đã được sử dụng bởi tài khoản khác' });
        }

        await pool.request()
            .input('id', sql.Int, Number(userId))
            .input('name', sql.NVarChar(100), nextName)
            .input('email', sql.VarChar(150), nextEmail)
            .input('phone', sql.VarChar(20), nextPhone)
            .query(`
                UPDATE NguoiDung
                SET ho_va_ten = @name,
                    email = @email,
                    so_dien_thoai = @phone,
                    ngay_cap_nhat = SYSDATETIME()
                WHERE ma_nguoi_dung = @id
            `);

        const result = await pool.request()
            .input('userId', sql.Int, Number(userId))
            .query(`SELECT ma_nguoi_dung, ho_va_ten, email, vai_tro, so_dien_thoai, anh_dai_dien, trang_thai FROM NguoiDung WHERE ma_nguoi_dung = @userId`);

        const user = result.recordset[0];
        if (!user) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng sau khi cập nhật' });
        }

        return res.json({
            success: true,
            message: 'Cập nhật hồ sơ thành công',
            data: publicUser(user)
        });
    } catch (error) {
        console.error('Lỗi cập nhật thông tin cá nhân:', error);
        return res.status(500).json({ success: false, message: 'Không thể cập nhật thông tin cá nhân' });
    }
};

const getAdminDashboard = async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT
                (SELECT COUNT(*) FROM NguoiDung) AS totalUsers,
                (SELECT COUNT(*) FROM ODAT WHERE trang_thai = 'trong') AS availablePlots,
                (SELECT COUNT(*) FROM ODAT WHERE trang_thai = 'da_thue') AS rentedPlots,
                (SELECT COUNT(*) FROM HopDongThue WHERE trang_thai_hop_dong = 'hieu_luc') AS activeContracts
        `);
        return res.json({ success: true, data: result.recordset[0] });
    } catch (error) {
        console.error('Lỗi dashboard admin:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải dữ liệu quản trị' });
    }
};

const getPublicStats = async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`
            SELECT
                (SELECT COUNT(*) FROM NguoiDung WHERE vai_tro = 'khach_hang' AND trang_thai = 'hoat_dong') AS totalUsers,
                (SELECT COUNT(*) FROM ODAT WHERE trang_thai = 'trong') AS availablePlots,
                (SELECT COALESCE(SUM(tong_dien_tich_ha), 0) FROM NongTrai WHERE trang_thai = 'hoat_dong') AS greenAreaHa
        `);
        return res.json({ success: true, data: result.recordset[0] });
    } catch (error) {
        console.error('Lỗi tải số liệu công khai:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải số liệu trang chủ' });
    }
};

module.exports = { login, register, forgotPassword, resetPassword, changePassword, getMe, updateMe, getAdminDashboard, getPublicStats };
