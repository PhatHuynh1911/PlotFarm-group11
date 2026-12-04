// Single-process throttle. A multi-instance deployment needs a shared rate-limit store.
const createAuthRateLimit = ({ limit, windowMs = 15 * 60 * 1000, now = Date.now }) => {
    const attempts = new Map();
    return (req, res, next) => {
        const time = now();
        for (const [key, value] of attempts) if (value.until <= time) attempts.delete(key);
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        const entry = attempts.get(key) || { count: 0, until: time + windowMs };
        if (attempts.size >= 10000 && !attempts.has(key)) {
            return res.status(429).json({ success: false, message: 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau.' });
        }
        entry.count += 1;
        attempts.set(key, entry);
        if (entry.count > limit) {
            res.set('Retry-After', String(Math.ceil((entry.until - time) / 1000)));
            return res.status(429).json({ success: false, message: 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.' });
        }
        next();
    };
};
module.exports = { createAuthRateLimit };
