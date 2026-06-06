const express = require('express');
const { 
  getDashboardAnalytics, 
  getAdminDashboard,
  getUserDashboard,
  getProjectStats,
  getUserStats,
  getRecentActivity
} = require('../controllers/dashboard.controller');
const { verifyToken, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

// Admin only routes
router.get('/analytics', verifyToken, authorize('admin'), getDashboardAnalytics);
router.get('/admin', verifyToken, authorize('admin'), getAdminDashboard);
router.get('/stats/projects', verifyToken, authorize('admin'), getProjectStats);
router.get('/stats/users', verifyToken, authorize('admin'), getUserStats);
router.get('/recent-activity', verifyToken, authorize('admin'), getRecentActivity);

// User dashboard (both admin and user can access their own dashboard)
router.get('/user', verifyToken, getUserDashboard);
router.get('/my-stats', verifyToken, getUserDashboard);

// Main dashboard endpoint (redirects based on role)
router.get('/', verifyToken, async (req, res, next) => {
  if (req.user.role === 'admin') {
    return getDashboardAnalytics(req, res, next);
  } else {
    return getUserDashboard(req, res, next);
  }
});

module.exports = router;