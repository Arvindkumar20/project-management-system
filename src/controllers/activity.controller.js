const ActivityLog = require("../models/ActivityLog.model");
const { ApiResponse } = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");

const getActivities = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const action = req.query.action;
  const days = parseInt(req.query.days) || 7;

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const query = {
    createdAt: { $gte: startDate },
  };

  if (action && action !== "") {
    query.action = action;
  }

  const total = await ActivityLog.countDocuments(query);
  const activities = await ActivityLog.find(query)
    .populate("performedBy", "name email avatar")
    .populate("targetUser", "name email")
    .populate("targetProject", "title description")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  // Group activities by date
  const groupedActivities = activities.reduce((acc, activity) => {
    const date = activity.createdAt.toISOString().split("T")[0];
    if (!acc[date]) {
      acc[date] = [];
    }
    acc[date].push(activity);
    return acc;
  }, {});

  res.json(
    new ApiResponse(200, "Recent activities retrieved", {
      activities: groupedActivities, // Now returns grouped object
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
      summary: {
        totalActivities: total,
        dateRange: `${days} days`,
        uniqueUsers: [
          ...new Set(activities.map((a) => a.performedBy?._id?.toString())),
        ].length,
      },
    }),
  );
});

module.exports = { getActivities };
