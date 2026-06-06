const User = require("../models/User.model");
const ActivityLog = require("../models/ActivityLog.model");
const { ApiError, ApiResponse } = require("../utils/ApiError");

const cloudinary = require("cloudinary").v2;
const fs = require("fs");
const asyncHandler = require("../utils/asyncHandler");

const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new ApiError(400, "User with this email already exists");
  }

  const user = await User.create({
    name,
    email,
    password,
    role: role || "user",
  });

  await ActivityLog.create({
    action: "user_created",
    performedBy: req.user._id,
    targetUser: user._id,
    metadata: { email: user.email, role: user.role },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  const userResponse = user.toObject();
  delete userResponse.password;

  res
    .status(201)
    .json(new ApiResponse(201, "User created successfully", userResponse));
});

const getUsers = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const search = req.query.search || "";
  const role = req.query.role;
  const isActive =
    req.query.isActive !== undefined
      ? req.query.isActive === "true"
      : undefined;

  const query = {};

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
    ];
  }

  if (role && role !== "all") {
    query.role = role;
  }

  if (isActive !== undefined) {
    query.isActive = isActive;
  }

  const total = await User.countDocuments(query);
  const users = await User.find(query)
    .select("-password")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  res.json(
    new ApiResponse(200, "Users retrieved successfully", {
      users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    }),
  );
});

const getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select("-password");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  res.json(new ApiResponse(200, "User retrieved successfully", user));
});

const updateUser = asyncHandler(async (req, res) => {
  const { name, email, role, isActive } = req.body;

  const user = await User.findById(req.params.id);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (email && email !== user.email) {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new ApiError(400, "Email already in use");
    }
    user.email = email;
  }

  if (name) user.name = name;
  if (role && req.user.role === "admin") user.role = role;
  if (isActive !== undefined && req.user.role === "admin")
    user.isActive = isActive;

  await user.save();

  await ActivityLog.create({
    action: "user_updated",
    performedBy: req.user._id,
    targetUser: user._id,
    metadata: { updates: { name, email, role, isActive } },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  const userResponse = user.toObject();
  delete userResponse.password;

  res.json(new ApiResponse(200, "User updated successfully", userResponse));
});

const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (
    user.role === "admin" &&
    req.user.role === "admin" &&
    user._id.toString() === req.user._id.toString()
  ) {
    throw new ApiError(400, "Cannot delete your own admin account");
  }

  await user.deleteOne();

  await ActivityLog.create({
    action: "user_deleted",
    performedBy: req.user._id,
    targetUser: user._id,
    metadata: { email: user.email, role: user.role },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json(new ApiResponse(200, "User deleted successfully"));
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;

  if (!["admin", "user"].includes(role)) {
    throw new ApiError(400, "Invalid role");
  }

  const user = await User.findById(req.params.id);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  user.role = role;
  await user.save();

  await ActivityLog.create({
    action: "user_updated",
    performedBy: req.user._id,
    targetUser: user._id,
    metadata: { roleChanged: { from: user.role, to: role } },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json(
    new ApiResponse(200, "User role updated successfully", { role: user.role }),
  );
});

// Configure Cloudinary (add to your config file)
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Get single user for editing
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching user",
      error: error.message,
    });
  }
};

// Update user (admin only)
const updateUserByAdmin = async (req, res) => {
  console.log(req.file);
  try {
    const { id } = req.params;
    const { name, email, role, isActive, password } = req.body;

    // Check user exists
    const user = await User.findById(id);

    if (!user) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const updateData = {
      updatedAt: Date.now(),
    };

    // Name
    if (name !== undefined) {
      updateData.name = name;
    }

    // Email
    if (email !== undefined) {
      const existingUser = await User.findOne({
        email,
        _id: { $ne: id },
      });

      if (existingUser) {
        if (req.file && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }

        return res.status(400).json({
          success: false,
          message: "Email already exists",
        });
      }

      updateData.email = email;
    }

    // Role
    if (role !== undefined) {
      updateData.role = role;
    }

    // Active Status
    if (isActive !== undefined) {
      updateData.isActive = isActive;
    }

    // Password
    if (password !== undefined && password.trim() !== "") {
      if (password.length < 8) {
        if (req.file && fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }

        return res.status(400).json({
          success: false,
          message: "Password must be at least 8 characters",
        });
      }

      updateData.password = password;
    }

    // Avatar Upload
    if (req.file) {
      // Delete old avatar
      if (user.publicId) {
        await cloudinary.uploader.destroy(user.publicId);
      }

      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: "avatars",
        width: 300,
        height: 300,
        crop: "fill",
        gravity: "face",
      });

      updateData.avatar = result.secure_url;
      updateData.publicId = result.public_id;

      if (fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    }

    const updatedUser = await User.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    }).select("-password");

    return res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    console.log(error);
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    return res.status(500).json({
      success: false,
      message: "Error updating user",
      error: error.message,
    });
  }
};

// Get all users with pagination and filtering
exports.getAllUsers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const { role, isActive, search } = req.query;

    // Build filter object
    let filter = {};
    if (role) filter.role = role;
    if (isActive !== undefined) filter.isActive = isActive === "true";
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const users = await User.find(filter)
      .select("-password")
      .sort("-createdAt")
      .skip(skip)
      .limit(limit);

    const total = await User.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching users",
      error: error.message,
    });
  }
};
module.exports = {
  createUser,
  getUsers,
  getUser,
  updateUser,
  deleteUser,
  updateUserRole,
  updateUserByAdmin,
};
