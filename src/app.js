const express = require("express");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const authRoutes = require("./routes/auth.routes.js");
// const authRoutes = require('./routes/auth.routes');
const userRoutes = require("./routes/user.routes");
const projectRoutes = require("./routes/project.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const activityRoutes = require("./routes/activity.routes");
const uploadRoutes = require("./routes/upload.routes");

const errorHandler = require("./middleware/errorHandler");
const { ApiError } = require("./utils/ApiError");

const app = express();
app.use(express.json());
app.use(helmet());
app.use(cors());
// Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/upload", uploadRoutes);

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({ status: "OK", timestamp: new Date() });
});

// 404 handler
app.use((req, res, next) => {
  next(new ApiError(404, `Route ${req.originalUrl} not found`));
});

// Global error handler
app.use(errorHandler);
app.use((req, res, next) => {
  console.log(req.method, req.url);
  next();
});
module.exports = app;
