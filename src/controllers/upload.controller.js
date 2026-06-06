const { uploadToCloudinary, uploadToLocal } = require('../config/cloudinary');
const { ApiResponse, ApiError } = require('../utils/ApiError');
const User = require("../models/User.model");
// const User = require("../models/user.model");
const asyncHandler = require('../utils/asyncHandler');
const fs = require('fs');
const path = require('path');

// Upload multiple files (for projects)
const uploadFile = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    throw new ApiError(400, 'No files uploaded');
  }
  
  const uploadedFiles = [];
  
  for (const file of req.files) {
    try {
      // Try Cloudinary first, fallback to local
      let result;
      if (process.env.CLOUDINARY_CLOUD_NAME) {
        result = await uploadToCloudinary(file.path);
      } else {
        result = await uploadToLocal(file);
      }
      
      uploadedFiles.push({
        filename: file.originalname,
        url: result.url,
        publicId: result.publicId,
        uploadedAt: new Date()
      });
      
      // Clean up temp file
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    } catch (error) {
      console.error('Upload error for file:', file.originalname, error);
    }
  }
  
  res.json(new ApiResponse(200, 'Files uploaded successfully', { files: uploadedFiles }));
});

// Upload single avatar image


const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, "No file uploaded");
  }

  const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];

  if (!allowedTypes.includes(req.file.mimetype)) {
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    throw new ApiError(
      400,
      "Invalid file type. Only JPEG, PNG images are allowed for avatar."
    );
  }

  if (req.file.size > 2 * 1024 * 1024) {
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    throw new ApiError(400, "Avatar image size should be less than 2MB");
  }

  try {
    let result;

    if (process.env.CLOUDINARY_CLOUD_NAME) {
      result = await uploadToCloudinary(req.file.path, "avatars");
    } else {
      result = await uploadToLocal(req.file, "avatars");
    }

    // User update
    const user = await User.findByIdAndUpdate(
      req.user._id, // auth middleware se aayega
      {
        avatar: result.url,
        publicId: result.publicId,
      },
      {
        new: true,
      }
    );

    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    return res.status(200).json(
      new ApiResponse(200, "Avatar uploaded successfully", {
        avatar: user.avatar,
        publicId: user.publicId,
      })
    );
  } catch (error) {
    console.error("Avatar upload error:", error);

    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    throw new ApiError(500, "Failed to upload avatar. Please try again.");
  }
});

module.exports = {
  uploadFile,
  uploadAvatar
};