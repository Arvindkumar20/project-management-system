const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");
const User = require("../models/User.model");
const ActivityLog = require("../models/ActivityLog.model");
const { ApiError, ApiResponse } = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
dotenv.config();
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || "7d",
  });
};

// Existing login function
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new ApiError(400, "Please provide email and password");
  }

  const user = await User.findOne({ email }).select("+password");

  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  const isPasswordValid = await user.comparePassword(password);

  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (!user.isActive) {
    throw new ApiError(
      401,
      "Account is deactivated. Please contact administrator",
    );
  }

  const token = generateToken(user._id);
if(!token) return;
  // Update last login
  user.lastLogin = new Date();
  await user.save();

  const userResponse = user.toObject();
  delete userResponse.password;

  res.json(
    new ApiResponse(200, "Login successful", {
      user: userResponse,
      token,
    }),
  );
});

// New Signup function
const signup = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    confirmPassword,
    inviteCode = "76r473rg",
  } = req.body;

  // Check if signup is enabled
  const SIGNUP_ENABLED = process.env.ALLOW_SIGNUP === "true";
  const SIGNUP_INVITE_ONLY = process.env.INVITE_ONLY_SIGNUP === "true";
  const MASTER_INVITE_CODE = process.env.MASTER_INVITE_CODE;

  // Check if signup is allowed
  if (!SIGNUP_ENABLED) {
    throw new ApiError(
      403,
      "Registration is currently disabled. Please contact administrator.",
    );
  }

  // Validate passwords match
  if (password !== confirmPassword) {
    throw new ApiError(400, "Passwords do not match");
  }

  // Check if user exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new ApiError(400, "User with this email already exists");
  }

  // Validate invite code if invite-only mode
  if (SIGNUP_INVITE_ONLY) {
    if (!inviteCode || inviteCode !== MASTER_INVITE_CODE) {
      throw new ApiError(403, "Invalid or missing invite code");
    }
  }

  // Check if this is the first user (will be admin)
  const userCount = await User.countDocuments();
  const role = userCount === 0 ? "admin" : "user";

  // Create user
  const user = await User.create({
    name,
    email,
    password,
    role,
    isActive: true,
  });

  // Log activity
  await ActivityLog.create({
    action: "user_created",
    performedBy: user._id,
    targetUser: user._id,
    metadata: {
      email: user.email,
      role: user.role,
      signup: true,
    },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  // Generate token
  const token = generateToken(user._id);

  const userResponse = user.toObject();
  delete userResponse.password;

  res.status(201).json(
    new ApiResponse(201, "Account created successfully", {
      user: userResponse,
      token,
      message:
        role === "admin"
          ? "Welcome! You are the first user and have been granted admin privileges."
          : "Account created successfully!",
    }),
  );
});

// Get current user
const getCurrentUser = asyncHandler(async (req, res) => {
  
  res.json(new ApiResponse(200, "Current user retrieved", req.user));
});

// Request password reset
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  if (!user) {
    throw new ApiError(404, "No user found with this email");
  }

  // Generate reset token (in production, send email with reset link)
  const resetToken = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });

  // In production, send email here
  // For demo, return token (in real app, NEVER return token in response)
  res.json(
    new ApiResponse(200, "Password reset instructions sent", {
      resetToken:
        process.env.NODE_ENV === "development" ? resetToken : undefined,
    }),
  );
});

// Reset password
const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword, confirmPassword } = req.body;

  if (newPassword !== confirmPassword) {
    throw new ApiError(400, "Passwords do not match");
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      throw new ApiError(404, "User not found");
    }

    user.password = newPassword;
    await user.save();

    res.json(new ApiResponse(200, "Password reset successfully"));
  } catch (error) {
    throw new ApiError(400, "Invalid or expired reset token");
  }
});
// Add this function to check signup status
const getSignupStatus = asyncHandler(async (req, res) => {
  const SIGNUP_ENABLED = process.env.ALLOW_SIGNUP === "true";
  const INVITE_ONLY = process.env.INVITE_ONLY_SIGNUP === "true";

  res.json(
    new ApiResponse(200, "Signup status retrieved", {
      enabled: SIGNUP_ENABLED,
      inviteOnly: INVITE_ONLY,
      message: SIGNUP_ENABLED
        ? "Registration is open"
        : "Registration is currently closed",
    }),
  );
});
module.exports = {
  login,
  signup,
  getCurrentUser,
  forgotPassword,
  resetPassword,
  getSignupStatus,
};
