const Project = require("../models/Project.model");
const ActivityLog = require("../models/ActivityLog.model");
const { ApiError, ApiResponse } = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const User = require("../models/User.model");

const createProject = asyncHandler(async (req, res) => {
  const { title, description, startDate, endDate, status, assignedUsers } =
    req.body;

  const project = await Project.create({
    title,
    description,
    startDate,
    endDate,
    status,
    assignedUsers: assignedUsers || [],
    createdBy: req.user._id,
  });

  const populatedProject = await Project.findById(project._id)
    .populate("assignedUsers", "name email avatar")
    .populate("createdBy", "name email");

  await ActivityLog.create({
    action: "project_created",
    performedBy: req.user._id,
    targetProject: project._id,
    metadata: { title: project.title },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res
    .status(201)
    .json(
      new ApiResponse(201, "Project created successfully", populatedProject),
    );
});

const getProjects = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const search = req.query.search || "";
  const status = req.query.status;
  const assignedUserId = req.query.assignedUser;

  const query = {};

  // Non-admin users only see their assigned projects
  if (req.user.role !== "admin") {
    query.assignedUsers = req.user._id;
  }

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }

  if (status && status !== "all") {
    query.status = status;
  }

  if (assignedUserId && req.user.role === "admin") {
    query.assignedUsers = assignedUserId;
  }

  const total = await Project.countDocuments(query);
  const projects = await Project.find(query)
    .populate("assignedUsers", "name email avatar")
    .populate("createdBy", "name email")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  res.json(
    new ApiResponse(200, "Projects retrieved successfully", {
      projects,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    }),
  );
});

const getProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id)
    .populate("assignedUsers", "name email avatar")
    .populate("createdBy", "name email");

  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  // Check if user has access
  if (
    req.user.role !== "admin" &&
    !project.assignedUsers.some(
      (user) => user._id.toString() === req.user._id.toString(),
    )
  ) {
    throw new ApiError(403, "You do not have access to this project");
  }

  res.json(new ApiResponse(200, "Project retrieved successfully", project));
});

const updateProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);

  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  const { title, description, startDate, endDate, status, assignedUsers } =
    req.body;

  if (title) project.title = title;
  if (description) project.description = description;
  if (startDate) project.startDate = startDate;
  if (endDate) project.endDate = endDate;
  if (status) project.status = status;
  if (assignedUsers) project.assignedUsers = assignedUsers;

  await project.save();

  const updatedProject = await Project.findById(project._id)
    .populate("assignedUsers", "name email avatar")
    .populate("createdBy", "name email");

  await ActivityLog.create({
    action: "project_updated",
    performedBy: req.user._id,
    targetProject: project._id,
    metadata: { title: project.title, updates: req.body },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json(
    new ApiResponse(200, "Project updated successfully", updatedProject),
  );
});

const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);

  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  await project.deleteOne();

  await ActivityLog.create({
    action: "project_deleted",
    performedBy: req.user._id,
    targetProject: project._id,
    metadata: { title: project.title },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json(new ApiResponse(200, "Project deleted successfully"));
});

const updateProjectStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;

  if (!["pending", "in-progress", "completed"].includes(status)) {
    throw new ApiError(400, "Invalid status");
  }

  const project = await Project.findById(req.params.id);

  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  // Check if user is assigned to the project
  if (
    req.user.role !== "admin" &&
    !project.assignedUsers.includes(req.user._id)
  ) {
    throw new ApiError(403, "You are not assigned to this project");
  }

  const oldStatus = project.status;
  project.status = status;
  await project.save();

  await ActivityLog.create({
    action: "status_changed",
    performedBy: req.user._id,
    targetProject: project._id,
    metadata: { oldStatus, newStatus: status, title: project.title },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res.json(
    new ApiResponse(200, "Project status updated successfully", {
      status: project.status,
    }),
  );
});
const removeUserFromProject = asyncHandler(async (req, res) => {
  const { projectId, userId } = req.params;

  // Find the project
  const project = await Project.findById(projectId);

  if (!project) {
    return res.status(404).json(new ApiResponse(404, "Project not found"));
  }

  // Check if user is assigned to this project
  if (!project.assignedUsers.includes(userId)) {
    return res
      .status(400)
      .json(new ApiResponse(400, "User is not assigned to this project"));
  }

  // Remove user from assignedUsers array
  project.assignedUsers = project.assignedUsers.filter(
    (id) => id.toString() !== userId,
  );

  await project.save();

  // Populate the updated project
  const populatedProject = await Project.findById(projectId)
    .populate("assignedUsers", "name email avatar")
    .populate("createdBy", "name email");

  // Log activity
  await ActivityLog.create({
    action: "user_removed_from_project",
    performedBy: req.user._id,
    targetProject: project._id,
    targetUser: userId,
    metadata: {
      projectTitle: project.title,
      userId: userId,
    },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        "User removed from project successfully",
        populatedProject,
      ),
    );
});

// Assign user to project (enhanced version)
const assignUserToProject = asyncHandler(async (req, res) => {
  const { projectId, userId } = req.params;
  // 6a23cb3fc8f4b127ba5fcf1e
  console.log(projectId, userId);
  // Find the project
  const project = await Project.findById(projectId);
  console.log(project);
  if (!project) {
    return res.status(404).json(new ApiResponse(404, "Project not found"));
  }
  console.log("jfhdguidfh");

  // Check if user exists
  const user = await User.findById(userId);
  if (!user) {
    return res.status(404).json(new ApiResponse(404, "User not found"));
  }

  // Check if user is already assigned
  if (project.assignedUsers.includes(userId)) {
    return res
      .status(400)
      .json(new ApiResponse(400, "User already assigned to this project"));
  }

  // Add user to assignedUsers array
  project.assignedUsers.push(userId);
  await project.save();

  // Populate the updated project
  const populatedProject = await Project.findById(projectId)
    .populate("assignedUsers", "name email avatar")
    .populate("createdBy", "name email");
  // Log activity
  await ActivityLog.create({
    action: "user_assigned_to_project",
    performedBy: req.user._id,
    targetProject: project._id,
    targetUser: userId,
    metadata: {
      projectTitle: project.title,
      userName: user.name,
    },
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        "User assigned to project successfully",
        populatedProject,
      ),
    );
});

module.exports = {
  createProject,
  getProjects,
  getProject,
  updateProject,
  deleteProject,
  removeUserFromProject,
  assignUserToProject,
  updateProjectStatus,
};
