const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const uploadToCloudinary = async (filePath, folder = 'projects') => {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder,
      resource_type: 'auto',
    });
    
    // Clean up local file
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    
    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw error;
  }
};

const uploadToLocal = async (file, folder = 'uploads') => {
  const uploadDir = path.join(__dirname, '../uploads', folder);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  
  // Handle both single file and multiple files
  let fileName;
  let filePath;
  
  if (file.path) {
    // File from multer disk storage
    fileName = `${Date.now()}-${file.originalname}`;
    filePath = path.join(uploadDir, fileName);
    fs.copyFileSync(file.path, filePath);
    fs.unlinkSync(file.path); // Remove temp file
  } else {
    // File from memory storage or direct upload
    fileName = `${Date.now()}-${file.originalname}`;
    filePath = path.join(uploadDir, fileName);
    fs.writeFileSync(filePath, file.buffer);
  }
  
  // Return relative URL for local access
  const url = `/uploads/${folder}/${fileName}`;
  
  return {
    url,
    publicId: fileName,
  };
};

module.exports = {
  uploadToCloudinary,
  uploadToLocal,
  cloudinary,
};