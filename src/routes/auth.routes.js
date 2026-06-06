const express = require("express");
const {
  login,
  signup,
  getCurrentUser,
  forgotPassword,
  resetPassword,
  getSignupStatus,
} = require("../controllers/auth.controller");
const { verifyToken } = require("../middleware/auth.middleware");
const {
  validateLogin,
  validateSignup,
  validateForgotPassword,
  validateResetPassword,
} = require("../validators/auth.validator");
const validate = require("../middleware/validate");

const router = express.Router();
// Add this route
router.post("/login", validateLogin, validate, login);
router.post("/signup", validateSignup, validate, signup);
router.post(
  "/forgot-password",
  validateForgotPassword,
  validate,
  forgotPassword,
);
router.post("/reset-password", validateResetPassword, validate, resetPassword);
router.get("/me", verifyToken, getCurrentUser);
router.get("/signup-status", getSignupStatus);

module.exports = router;
