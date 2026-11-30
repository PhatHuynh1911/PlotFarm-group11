const express = require('express');
const router = express.Router();
const { getStreamUrl, saveCamera } = require('../controllers/cameraController');
const { authenticate, authorize } = require('../middleware/authMiddleware');

router.use(authenticate);
router.get('/stream/:plotId', getStreamUrl);
router.get('/plot/:plotId', getStreamUrl);
router.put('/plot/:plotId', authorize('nong_dan', 'quan_tri'), saveCamera);

module.exports = router;
