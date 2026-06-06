const express = require('express');
const { getActivities } = require('../controllers/activity.controller');
const { verifyToken, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', verifyToken, authorize('admin'), getActivities);

module.exports = router;