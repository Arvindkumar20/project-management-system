const express = require('express');
const {
  createProject,
  getProjects,
  getProject,
  updateProject,
  deleteProject,
  updateProjectStatus,
  assignUserToProject,
  removeUserFromProject,
} = require('../controllers/project.controller');
const { verifyToken, authorize } = require('../middleware/auth.middleware');
const {
  validateCreateProject,
  validateUpdateProject,
  validateUpdateProjectStatus,
  validateProjectId,
} = require('../validators/project.validator');
const validate = require('../middleware/validate');

const router = express.Router();

// All routes require authentication
router.use(verifyToken);

// Routes accessible by both admin and users (with role-based access control)
router.get('/', getProjects);
router.get('/:id', validateProjectId, validate, getProject);
router.patch('/:id/status', validateUpdateProjectStatus, validate, updateProjectStatus);
router.post('/:projectId/users/:userId', assignUserToProject);
router.delete('/:projectId/users/:userId', removeUserFromProject);
// Admin only routes
router.post('/', authorize('admin'), validateCreateProject, validate, createProject);
router.put('/:id', authorize('admin'), validateUpdateProject, validate, updateProject);
router.delete('/:id', authorize('admin'), validateProjectId, validate, deleteProject);

module.exports = router;