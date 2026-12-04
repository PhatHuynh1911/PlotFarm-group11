const express = require('express');
const router = express.Router();
const { login, register, forgotPassword, resetPassword, changePassword, getMe, updateMe, getAdminDashboard } = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

const { createAuthRateLimit } = require('../middleware/authRateLimit');
router.post('/login', createAuthRateLimit({ limit: 100 }), login);
router.post('/register', createAuthRateLimit({ limit: 30 }), register);
router.post('/forgot-password', createAuthRateLimit({ limit: 5 }), forgotPassword);
router.post('/reset-password', createAuthRateLimit({ limit: 10 }), resetPassword);
router.patch('/change-password', authenticate, changePassword);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);
router.put('/me', authenticate, updateMe);
router.get('/admin-dashboard', authenticate, authorize('quan_tri'), getAdminDashboard);

module.exports = router;
