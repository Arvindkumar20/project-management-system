const express = require('express');
const multer = require('multer');
const path = require('path');
const { uploadFile, uploadAvatar } = require('../controllers/upload.controller');
const { verifyToken } = require('../middleware/auth.middleware');
const { upload } = require('../middleware/upload/upload');

const router = express.Router();



// Routes
router.post('/', verifyToken, upload.array('files', 3), uploadFile);
router.post('/avatar', verifyToken, upload.single('file'), uploadAvatar);

module.exports = router;