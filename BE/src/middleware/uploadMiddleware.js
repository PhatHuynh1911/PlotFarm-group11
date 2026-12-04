const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadDirectory = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDirectory);
    },
    filename: function (req, file, cb) {
        const ext = path.extname(file.originalname).toLowerCase();
        const safeBaseName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E6);
        cb(null, `plotfarm-${safeBaseName}-${uniqueSuffix}${ext}`);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedImageTypes = /^\.(jpeg|jpg|png|webp|gif)$/;
    const allowedVideoTypes = /^\.(mp4|mov|webm|avi|mkv)$/;
    const ext = path.extname(file.originalname).toLowerCase();
    const image = allowedImageTypes.test(ext) && ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype);
    const video = allowedVideoTypes.test(ext) && ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-msvideo', 'video/x-matroska'].includes(file.mimetype);
    if (image || video) {
        return cb(null, true);
    }
    cb(new Error('Chỉ chấp nhận tệp hình ảnh hoặc video!'));
};

const upload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // Tối đa 10MB
    fileFilter: fileFilter
});

// Hỗ trợ cả import trực tiếp (require) lẫn destructuring { uploadPlotImage } từ adminRoutes
upload.uploadPlotImage = upload;
upload.upload = upload;

module.exports = upload;
