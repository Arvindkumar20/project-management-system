const User = require('../models/User.model');
const Project = require('../models/Project.model');
const ActivityLog = require('../models/ActivityLog.model');
const { ApiResponse } = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const mongoose = require('mongoose');

// Admin Dashboard Analytics
const getDashboardAnalytics = asyncHandler(async (req, res) => {
  const today = new Date();
  const nextWeek = new Date();
  nextWeek.setDate(today.getDate() + 7);
  
  const lastMonth = new Date();
  lastMonth.setMonth(lastMonth.getMonth() - 1);
  
  // Parallel queries for better performance
  const [
    totalUsers,
    activeUsers,
    totalProjects,
    projectsByStatus,
    projectsTimeline,
    userGrowth,
    recentActivities,
    topPerformers
  ] = await Promise.all([
    // Total users
    User.countDocuments({ isActive: true }),
    
    // Active users (logged in within last 30 days)
    User.countDocuments({ 
      isActive: true, 
      updatedAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } 
    }),
    
    // Total projects
    Project.countDocuments(),
    
    // Projects grouped by status
    Project.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          projects: { $push: { title: '$title', _id: '$_id' } }
        }
      }
    ]),
    
    // Projects timeline (monthly creation)
    Project.aggregate([
      {
        $match: {
          createdAt: { $gte: lastMonth }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]),
    
    // User growth over time
    User.aggregate([
      {
        $match: {
          createdAt: { $gte: lastMonth }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
      { $limit: 30 }
    ]),
    
    // Recent activities
    ActivityLog.find()
      .populate('performedBy', 'name email')
      .populate('targetProject', 'title')
      .populate('targetUser', 'name email')
      .sort({ createdAt: -1 })
      .limit(10),
    
    // Top performing projects (based on completion)
    Project.aggregate([
      {
        $match: {
          status: 'completed',
          endDate: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: '$createdBy',
          completedProjects: { $sum: 1 },
          avgCompletionTime: {
            $avg: {
              $subtract: ['$endDate', '$startDate']
            }
          }
        }
      },
      { $sort: { completedProjects: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' }
    ])
  ]);
  
  // Calculate statistics
  const pendingProjects = projectsByStatus.find(s => s._id === 'pending')?.count || 0;
  const inProgressProjects = projectsByStatus.find(s => s._id === 'in-progress')?.count || 0;
  const completedProjects = projectsByStatus.find(s => s._id === 'completed')?.count || 0;
  
  // Projects ending soon (within next 7 days)
  const projectsEndingSoon = await Project.countDocuments({
    status: { $ne: 'completed' },
    endDate: { $gte: today, $lte: nextWeek }
  });
  
  // Overdue projects
  const overdueProjects = await Project.countDocuments({
    status: { $ne: 'completed' },
    endDate: { $lt: today }
  });
  
  // Completion rate
  const completionRate = totalProjects > 0 
    ? ((completedProjects / totalProjects) * 100).toFixed(2) 
    : 0;
  
  // Recent projects
  const recentProjects = await Project.find()
    .populate('assignedUsers', 'name email avatar')
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 })
    .limit(5);
  
  // Recent users
  const recentUsers = await User.find()
    .select('-password')
    .sort({ createdAt: -1 })
    .limit(5);
  
  // Prepare timeline data
  const timelineData = projectsTimeline.map(item => ({
    month: `${item._id.year}-${item._id.month}`,
    projects: item.count
  }));
  
  // Prepare user growth data
  const userGrowthData = userGrowth.map(item => ({
    date: `${item._id.year}-${item._id.month}-${item._id.day}`,
    users: item.count
  }));
  
  res.json(new ApiResponse(200, 'Dashboard analytics retrieved', {
    stats: {
      totalUsers,
      activeUsers,
      totalProjects,
      pendingProjects,
      inProgressProjects,
      completedProjects,
      projectsEndingSoon,
      overdueProjects,
      completionRate: parseFloat(completionRate),
      userEngagementRate: totalUsers > 0 ? ((activeUsers / totalUsers) * 100).toFixed(2) : 0
    },
    charts: {
      projectsByStatus: projectsByStatus.map(s => ({
        name: s._id === 'pending' ? 'Pending' : s._id === 'in-progress' ? 'In Progress' : 'Completed',
        value: s.count,
        color: s._id === 'pending' ? '#f59e0b' : s._id === 'in-progress' ? '#3b82f6' : '#10b981'
      })),
      projectsTimeline: timelineData,
      userGrowth: userGrowthData
    },
    recentData: {
      projects: recentProjects,
      users: recentUsers,
      activities: recentActivities
    },
    topPerformers: topPerformers.map(p => ({
      userName: p.user.name,
      completedProjects: p.completedProjects,
      avgCompletionTime: Math.round(p.avgCompletionTime / (1000 * 60 * 60 * 24)) // in days
    }))
  }));
});

// Admin Dashboard with more details
const getAdminDashboard = asyncHandler(async (req, res) => {
  const today = new Date();
  const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  
  const [
    monthlyStats,
    projectHealth,
    userRoles,
    activitySummary
  ] = await Promise.all([
    // Monthly statistics
    Project.aggregate([
      {
        $match: {
          createdAt: { $gte: startOfMonth, $lte: endOfMonth }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
          },
          inProgress: {
            $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
          }
        }
      }
    ]),
    
    // Project health metrics
    Project.aggregate([
      {
        $project: {
          health: {
            $switch: {
              branches: [
                { case: { $eq: ['$status', 'completed'] }, then: 'healthy' },
                { case: { $gte: ['$daysRemaining', 7] }, then: 'good' },
                { case: { $and: [
                  { $lt: ['$daysRemaining', 7] },
                  { $gt: ['$daysRemaining', 0] }
                ] }, then: 'warning' },
                { case: { $lt: ['$daysRemaining', 0] }, then: 'critical' }
              ],
              default: 'unknown'
            }
          }
        }
      },
      {
        $group: {
          _id: '$health',
          count: { $sum: 1 }
        }
      }
    ]),
    
    // User distribution by role
    User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          active: {
            $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
          }
        }
      }
    ]),
    
    // Activity summary
    ActivityLog.aggregate([
      {
        $group: {
          _id: {
            action: '$action',
            date: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
            }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.date': -1 } },
      { $limit: 50 }
    ])
  ]);
  
  res.json(new ApiResponse(200, 'Admin dashboard data retrieved', {
    monthlyStats: monthlyStats[0] || { total: 0, completed: 0, inProgress: 0 },
    projectHealth: projectHealth.reduce((acc, curr) => {
      acc[curr._id] = curr.count;
      return acc;
    }, {}),
    userRoles: userRoles.map(role => ({
      role: role._id,
      total: role.count,
      active: role.active
    })),
    activitySummary: activitySummary
  }));
});

// User Dashboard (for regular users)
const getUserDashboard = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const today = new Date();
  
  // Get user's assigned projects
  const userProjects = await Project.find({
    assignedUsers: userId
  });
  
  // Calculate user-specific stats
  const totalAssigned = userProjects.length;
  const completedProjects = userProjects.filter(p => p.status === 'completed').length;
  const inProgressProjects = userProjects.filter(p => p.status === 'in-progress').length;
  const pendingProjects = userProjects.filter(p => p.status === 'pending').length;
  
  // Projects due soon (within next 7 days)
  const dueSoonProjects = userProjects.filter(p => {
    const endDate = new Date(p.endDate);
    const daysUntilDue = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));
    return p.status !== 'completed' && daysUntilDue <= 7 && daysUntilDue >= 0;
  });
  
  // Overdue projects
  const overdueProjects = userProjects.filter(p => {
    const endDate = new Date(p.endDate);
    return p.status !== 'completed' && endDate < today;
  });
  
  // Recent activity on user's projects
  const projectIds = userProjects.map(p => p._id);
  const recentActivity = await ActivityLog.find({
    targetProject: { $in: projectIds }
  })
    .populate('performedBy', 'name email')
    .populate('targetProject', 'title')
    .sort({ createdAt: -1 })
    .limit(10);
  
  // Upcoming deadlines (next 5 projects)
  const upcomingDeadlines = userProjects
    .filter(p => p.status !== 'completed')
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
    .slice(0, 5)
    .map(p => ({
      _id: p._id,
      title: p.title,
      endDate: p.endDate,
      daysRemaining: Math.ceil((new Date(p.endDate) - today) / (1000 * 60 * 60 * 24)),
      status: p.status
    }));
  
  // Completion rate
  const completionRate = totalAssigned > 0 
    ? ((completedProjects / totalAssigned) * 100).toFixed(2)
    : 0;
  
  res.json(new ApiResponse(200, 'User dashboard retrieved', {
    stats: {
      totalAssigned,
      completedProjects,
      inProgressProjects,
      pendingProjects,
      dueSoon: dueSoonProjects.length,
      overdue: overdueProjects.length,
      completionRate: parseFloat(completionRate)
    },
    upcomingDeadlines,
    recentActivity,
    projects: userProjects.slice(0, 5) // Last 5 projects
  }));
});

// Project Statistics
const getProjectStats = asyncHandler(async (req, res) => {
  const stats = await Project.aggregate([
    {
      $facet: {
        'statusBreakdown': [
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              percentage: { $avg: 1 }
            }
          }
        ],
        'monthlyTrends': [
          {
            $group: {
              _id: {
                year: { $year: '$createdAt' },
                month: { $month: '$createdAt' }
              },
              count: { $sum: 1 }
            }
          },
          { $sort: { '_id.year': 1, '_id.month': 1 } },
          { $limit: 12 }
        ],
        'averageDuration': [
          {
            $match: { status: 'completed' }
          },
          {
            $project: {
              duration: {
                $divide: [
                  { $subtract: ['$endDate', '$startDate'] },
                  1000 * 60 * 60 * 24
                ]
              }
            }
          },
          {
            $group: {
              _id: null,
              avgDays: { $avg: '$duration' },
              minDays: { $min: '$duration' },
              maxDays: { $max: '$duration' }
            }
          }
        ],
        'userAssignment': [
          {
            $unwind: '$assignedUsers'
          },
          {
            $group: {
              _id: '$assignedUsers',
              projectCount: { $sum: 1 }
            }
          },
          { $sort: { projectCount: -1 } },
          { $limit: 10 },
          {
            $lookup: {
              from: 'users',
              localField: '_id',
              foreignField: '_id',
              as: 'user'
            }
          },
          { $unwind: '$user' },
          {
            $project: {
              userName: '$user.name',
              userEmail: '$user.email',
              projectCount: 1
            }
          }
        ]
      }
    }
  ]);
  
  res.json(new ApiResponse(200, 'Project statistics retrieved', stats[0]));
});

// User Statistics (Admin view)
const getUserStats = asyncHandler(async (req, res) => {
  const stats = await User.aggregate([
    {
      $facet: {
        'totalCount': [
          { $count: 'total' }
        ],
        'roleDistribution': [
          {
            $group: {
              _id: '$role',
              count: { $sum: 1 },
              active: {
                $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
              },
              inactive: {
                $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] }
              }
            }
          }
        ],
        'registrationTrend': [
          {
            $group: {
              _id: {
                year: { $year: '$createdAt' },
                month: { $month: '$createdAt' },
                day: { $dayOfMonth: '$createdAt' }
              },
              count: { $sum: 1 }
            }
          },
          { $sort: { '_id.year': -1, '_id.month': -1, '_id.day': -1 } },
          { $limit: 30 }
        ],
        'activeUsers': [
          {
            $match: {
              updatedAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
            }
          },
          { $count: 'activeLast30Days' }
        ]
      }
    }
  ]);
  
  res.json(new ApiResponse(200, 'User statistics retrieved', stats[0]));
});

// Recent Activity Feed
const getRecentActivity = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const action = req.query.action;
  const days = parseInt(req.query.days) || 7;
  
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  const query = {
    createdAt: { $gte: startDate }
  };
  
  if (action) {
    query.action = action;
  }
  
  const total = await ActivityLog.countDocuments(query);
  const activities = await ActivityLog.find(query)
    .populate('performedBy', 'name email avatar')
    .populate('targetUser', 'name email')
    .populate('targetProject', 'title description')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);
  
  // Group activities by date
  const groupedActivities = activities.reduce((acc, activity) => {
    const date = activity.createdAt.toISOString().split('T')[0];
    if (!acc[date]) {
      acc[date] = [];
    }
    acc[date].push(activity);
    return acc;
  }, {});
  
  res.json(new ApiResponse(200, 'Recent activities retrieved', {
    activities: groupedActivities,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    },
    summary: {
      totalActivities: total,
      dateRange: `${days} days`,
      uniqueUsers: [...new Set(activities.map(a => a.performedBy?._id?.toString()))].length
    }
  }));
});

module.exports = {
  getDashboardAnalytics,
  getAdminDashboard,
  getUserDashboard,
  getProjectStats,
  getUserStats,
  getRecentActivity
};