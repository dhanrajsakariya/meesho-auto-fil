const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Middlewares
const authMiddleware = require('./middleware/auth');
const adminMiddleware = require('./middleware/adminAuth');
const { subscriptionCheckMiddleware } = require('./middleware/subscriptionCheck');

// Controllers
const authController = require('./controllers/authController');
const profileController = require('./controllers/profileController');
const subscriptionController = require('./controllers/subscriptionController');
const adminController = require('./controllers/adminController');
const listingLogController = require('./controllers/listingLogController');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for Chrome Extension origins (chrome-extension://*) and localhost
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve Admin Dashboard Static Assets & Extension Content for testing
app.use('/admin', express.static(path.join(__dirname, 'public')));
app.use('/content', express.static(path.join(__dirname, '../extension/content')));
app.use(express.static(path.join(__dirname, 'public')));

// Root health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    app: 'Meesho Auto-Lister Pro API',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// ================= AUTH ROUTES =================
app.post('/api/auth/signup', authController.signup);
app.post('/api/auth/login', authController.login);
app.get('/api/auth/me', authMiddleware, authController.me);

// ================= CATEGORY PROFILES ROUTES =================
app.get('/api/profiles/export/json', authMiddleware, profileController.exportJson);
app.post('/api/profiles/import/json', authMiddleware, profileController.importJson);
app.get('/api/profiles', authMiddleware, profileController.getAll);
app.get('/api/profiles/:id', authMiddleware, profileController.getById);
app.post('/api/profiles', authMiddleware, profileController.create);
app.put('/api/profiles/:id', authMiddleware, profileController.update);
app.delete('/api/profiles/:id', authMiddleware, profileController.delete);
app.post('/api/profiles/:id/duplicate', authMiddleware, profileController.duplicate);

// ================= SUBSCRIPTION ROUTES =================
app.get('/api/subscription/status', authMiddleware, subscriptionController.getStatus);
app.get('/api/subscription/plans', subscriptionController.getPlans);
app.post('/api/subscription/pay', authMiddleware, subscriptionController.processPayment);
app.get('/api/subscription/history', authMiddleware, subscriptionController.getPaymentHistory);

// ================= LISTING LOGS ROUTES =================
app.get('/api/logs', authMiddleware, listingLogController.getLogs);
app.post('/api/logs', authMiddleware, subscriptionCheckMiddleware, listingLogController.recordLog);

// ================= ADMIN DASHBOARD ROUTES =================
app.get('/api/admin/stats', authMiddleware, adminMiddleware, adminController.getStats);
app.get('/api/admin/users', authMiddleware, adminMiddleware, adminController.getUsers);
app.get('/api/admin/users/:id', authMiddleware, adminMiddleware, adminController.getUserById);
app.post('/api/admin/users/:id/toggle-status', authMiddleware, adminMiddleware, adminController.toggleUserStatus);
app.post('/api/admin/users/:id/modify-trial', authMiddleware, adminMiddleware, adminController.modifyTrial);
app.post('/api/admin/users/:id/modify-subscription', authMiddleware, adminMiddleware, adminController.modifySubscription);
app.get('/api/admin/plans', authMiddleware, adminMiddleware, adminController.getAllPlans);
app.put('/api/admin/plans/:id', authMiddleware, adminMiddleware, adminController.updatePlan);
app.get('/api/admin/payments', authMiddleware, adminMiddleware, adminController.getAllPayments);

// Fallback to admin UI for /admin/*
app.get('/admin/*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(` Meesho Auto-Lister API is running on http://localhost:${PORT}`);
    console.log(` Admin Dashboard available at http://localhost:${PORT}/admin`);
    console.log(`====================================================`);
  });
}

module.exports = app;
