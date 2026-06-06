const express = require("express");
const router = express.Router();

const {
  createUser,
  getUsers,
  getUser,
  updateUser,
  deleteUser,
  updateUserRole,
  updateUserByAdmin,
} = require("../controllers/user.controller");

const { verifyToken, authorize } = require("../middleware/auth.middleware");

const {
  validateCreateUser,
  validateUpdateUser,
  validateUpdateUserRole,
  validateUserId,
} = require("../validators/user.validator");

const validate = require("../middleware/validate");
const { upload } = require("../middleware/upload/upload");

// All routes require authentication + admin access
router.use(verifyToken);
router.use(authorize("admin"));

// User CRUD
router.post("/", validateCreateUser, validate, createUser);

router.get("/", getUsers);

router.get("/:id", validateUserId, validate, getUser);

router.patch(
  "/:id",
  validateUpdateUser,
  validate,
  upload.single("avatar"),
  updateUser,
);
router.patch(
  "/by-admin/:id",
  validateUpdateUser,
  validate,
  upload.single("avatar"),
  updateUserByAdmin,
);

router.delete("/:id", validateUserId, validate, deleteUser);

router.patch("/:id/role", validateUpdateUserRole, validate, updateUserRole);

module.exports = router;
