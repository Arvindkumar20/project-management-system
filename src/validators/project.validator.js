const { body, param, query } = require('express-validator');

const validateCreateProject = [
  body('title')
    .notEmpty()
    .withMessage('Project title is required')
    .isString()
    .withMessage('Title must be a string')
    .isLength({ min: 3, max: 100 })
    .withMessage('Project title must be between 3 and 100 characters')
    .trim()
    .escape(),
  
  body('description')
    .notEmpty()
    .withMessage('Project description is required')
    .isString()
    .withMessage('Description must be a string')
    .isLength({ min: 10, max: 2000 })
    .withMessage('Project description must be between 10 and 2000 characters')
    .trim()
    .escape(),
  
  body('startDate')
    .notEmpty()
    .withMessage('Start date is required')
    .isISO8601()
    .withMessage('Start date must be a valid date')
    .custom((value) => {
      const date = new Date(value);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (date < today) {
        throw new Error('Start date cannot be in the past');
      }
      return true;
    }),
  
  body('endDate')
    .notEmpty()
    .withMessage('End date is required')
    .isISO8601()
    .withMessage('End date must be a valid date')
    .custom((value, { req }) => {
      const startDate = new Date(req.body.startDate);
      const endDate = new Date(value);
      
      if (endDate <= startDate) {
        throw new Error('End date must be after start date');
      }
      
      const minDuration = 1; // minimum 1 day
      const diffTime = Math.abs(endDate - startDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays < minDuration) {
        throw new Error(`Project duration must be at least ${minDuration} day(s)`);
      }
      
      const maxDuration = 365; // maximum 365 days
      if (diffDays > maxDuration) {
        throw new Error(`Project duration cannot exceed ${maxDuration} days`);
      }
      
      return true;
    }),
  
  body('status')
    .optional()
    .isIn(['pending', 'in-progress', 'completed'])
    .withMessage('Status must be either pending, in-progress, or completed'),
  
  body('assignedUsers')
    .optional()
    .isArray()
    .withMessage('Assigned users must be an array')
    .custom((value) => {
      if (value && value.length > 50) {
        throw new Error('Cannot assign more than 50 users to a project');
      }
      return true;
    }),
  
  body('assignedUsers.*')
    .optional()
    .isMongoId()
    .withMessage('Each assigned user must be a valid MongoDB ID'),
];

const validateUpdateProject = [
  param('id')
    .isMongoId()
    .withMessage('Invalid project ID format'),
  
  body('title')
    .optional()
    .isString()
    .withMessage('Title must be a string')
    .isLength({ min: 3, max: 100 })
    .withMessage('Project title must be between 3 and 100 characters')
    .trim()
    .escape(),
  
  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .isLength({ min: 10, max: 2000 })
    .withMessage('Project description must be between 10 and 2000 characters')
    .trim()
    .escape(),
  
  body('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid date')
    .custom((value) => {
      const date = new Date(value);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (date < today) {
        throw new Error('Start date cannot be in the past');
      }
      return true;
    }),
  
  body('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid date')
    .custom((value, { req }) => {
      const startDate = req.body.startDate ? new Date(req.body.startDate) : null;
      const endDate = new Date(value);
      
      if (startDate && endDate <= startDate) {
        throw new Error('End date must be after start date');
      }
      
      return true;
    }),
  
  body('status')
    .optional()
    .isIn(['pending', 'in-progress', 'completed'])
    .withMessage('Status must be either pending, in-progress, or completed'),
  
  body('assignedUsers')
    .optional()
    .isArray()
    .withMessage('Assigned users must be an array')
    .custom((value) => {
      if (value && value.length > 50) {
        throw new Error('Cannot assign more than 50 users to a project');
      }
      return true;
    }),
  
  body('assignedUsers.*')
    .optional()
    .isMongoId()
    .withMessage('Each assigned user must be a valid MongoDB ID'),
];

const validateUpdateProjectStatus = [
  param('id')
    .isMongoId()
    .withMessage('Invalid project ID format'),
  
  body('status')
    .notEmpty()
    .withMessage('Status is required')
    .isIn(['pending', 'in-progress', 'completed'])
    .withMessage('Status must be either pending, in-progress, or completed'),
];

const validateProjectId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid project ID format'),
];

const validateGetProjects = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
    .toInt(),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
    .toInt(),
  
  query('search')
    .optional()
    .isString()
    .withMessage('Search term must be a string')
    .trim()
    .escape(),
  
  query('status')
    .optional()
    .isIn(['pending', 'in-progress', 'completed', 'all'])
    .withMessage('Invalid status filter'),
  
  query('assignedUser')
    .optional()
    .isMongoId()
    .withMessage('Invalid user ID for assigned user filter'),
  
  query('sortBy')
    .optional()
    .isIn(['createdAt', 'startDate', 'endDate', 'title', 'status'])
    .withMessage('Invalid sort field'),
  
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),
];

module.exports = {
  validateCreateProject,
  validateUpdateProject,
  validateUpdateProjectStatus,
  validateProjectId,
  validateGetProjects,
};