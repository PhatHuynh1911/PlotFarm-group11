const { sql, getPool } = require('../config/db');

async function access(req, res) {
    const pool = await getPool();
    const key = String(req.params.plotId).trim();
    const result = await pool.request()
        .input('id', sql.Int, /^\d+$/.test(key) && Number(key) <= 2147483647 ? Number(key) : null)
        .input('code', sql.VarChar(20), key)
        .input('viewer', sql.Int, Number(req.user.sub))
        .query(`SELECT o.ma_o_dat,
          CASE WHEN EXISTS (SELECT 1 FROM HopDongThue h WHERE h.ma_o_dat=o.ma_o_dat
            AND h.trang_thai_hop_dong='hieu_luc' AND h.ngay_bat_dau<=CAST(SYSDATETIME() AS DATE)
            AND h.ngay_ket_thuc>CAST(SYSDATETIME() AS DATE) AND h.ma_nguoi_dung=@viewer) THEN 1 ELSE 0 END AS owner,
          CASE WHEN EXISTS (SELECT 1 FROM HopDongThue h JOIN PhanCongNongDan p ON p.ma_hop_dong=h.ma_hop_dong
            WHERE h.ma_o_dat=o.ma_o_dat AND h.trang_thai_hop_dong='hieu_luc'
            AND h.ngay_bat_dau<=CAST(SYSDATETIME() AS DATE) AND h.ngay_ket_thuc>CAST(SYSDATETIME() AS DATE)
            AND p.ma_nong_dan=@viewer AND p.trang_thai='da_chap_nhan') THEN 1 ELSE 0 END AS farmer
          FROM ODat o WHERE (@id IS NOT NULL AND o.ma_o_dat=@id) OR (@id IS NULL AND o.so_hieu_o=@code)`);
    const plot = result.recordset[0];
    if (!plot) { res.status(404).json({ success: false, message: 'Không tìm thấy ô đất' }); return null; }
    if (!(req.user.role === 'quan_tri' || (req.user.role === 'nong_dan' && plot.farmer === 1)
        || (req.method === 'GET' && req.user.role === 'khach_hang' && plot.owner === 1))) {
        res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập camera ô đất này' }); return null;
    }
    return { pool, id: plot.ma_o_dat };
}

async function getStreamUrl(req, res) {
    try {
        const allowed = await access(req, res);
        if (!allowed) return;
        const result = await allowed.pool.request().input('id', sql.Int, allowed.id)
            .query('SELECT ma_camera, ma_o_dat, ten_camera, duong_dan_hls_stream AS luong_truc_tuyen_url, ngay_cap_nhat FROM CameraODat WHERE ma_o_dat=@id');
        res.json({ success: true, data: result.recordset[0] || null });
    } catch (error) {
        console.error('Camera read failed:', error.message);
        res.status(500).json({ success: false, message: 'Không thể tải camera. Vui lòng thử lại.' });
    }
}

async function saveCamera(req, res) {
    try {
        const allowed = await access(req, res);
        if (!allowed) return;
        let url;
        try {
            url = new URL(req.body.url);
            if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href.length > 500) throw new Error('invalid');
        } catch {
            return res.status(400).json({ success: false, message: 'URL phải dùng HTTP/HTTPS, tối đa 500 ký tự và không chứa tên đăng nhập hoặc mật khẩu.' });
        }
        await allowed.pool.request().input('id', sql.Int, allowed.id).input('url', sql.NVarChar(500), url.href)
            .query(`MERGE CameraODat WITH (HOLDLOCK) AS c USING (SELECT @id AS ma_o_dat) AS s ON c.ma_o_dat=s.ma_o_dat
                WHEN MATCHED THEN UPDATE SET duong_dan_hls_stream=@url, ngay_cap_nhat=SYSDATETIME()
                WHEN NOT MATCHED THEN INSERT (ma_o_dat, ma_dinh_danh_camera, ten_camera, duong_dan_hls_stream)
                  VALUES (@id, CONCAT('PLOTFARM-', @id), CONCAT(N'Camera ô ', @id), @url);`);
        res.json({ success: true, data: { luong_truc_tuyen_url: url.href }, message: 'Đã lưu liên kết camera' });
    } catch (error) {
        console.error('Camera save failed:', error.message);
        res.status(500).json({ success: false, message: 'Không thể lưu camera. Vui lòng thử lại.' });
    }
}
module.exports = { getStreamUrl, saveCamera };
