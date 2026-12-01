const db = require('../models/db');

async function checkSubscriptionStatus(user) {
  const now = new Date();
  const trialEnd = user.trial_ends_at ? new Date(user.trial_ends_at) : null;
  const subExpire = user.subscription_expires_at ? new Date(user.subscription_expires_at) : null;

  // If user is admin, bypass subscription limits
  if (user.role === 'admin') {
    return {
      isValid: true,
      status: 'active',
      planName: 'Administrator Pass',
      daysRemaining: 9999,
      isTrial: false
    };
  }

  // Active paid subscription
  if (user.subscription_status === 'active' && subExpire) {
    if (now <= subExpire) {
      const diffMs = subExpire - now;
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      return {
        isValid: true,
        status: 'active',
        daysRemaining: days,
        expiresAt: user.subscription_expires_at,
        isTrial: false
      };
    } else {
      // Mark as expired in DB
      await db.execute("UPDATE users SET subscription_status = 'expired' WHERE id = ?", [user.id]);
      return {
        isValid: false,
        status: 'expired',
        daysRemaining: 0,
        expiresAt: user.subscription_expires_at,
        isTrial: false,
        message: 'Your paid subscription has expired. Please renew your plan to continue.'
      };
    }
  }

  // Free trial period
  if (user.subscription_status === 'trial' || (!user.subscription_status && trialEnd)) {
    if (trialEnd && now <= trialEnd) {
      const diffMs = trialEnd - now;
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      return {
        isValid: true,
        status: 'trial',
        daysRemaining: days,
        trialEndsAt: user.trial_ends_at,
        isTrial: true
      };
    } else {
      // Trial expired
      await db.execute("UPDATE users SET subscription_status = 'expired' WHERE id = ?", [user.id]);
      return {
        isValid: false,
        status: 'expired',
        daysRemaining: 0,
        trialEndsAt: user.trial_ends_at,
        isTrial: true,
        message: 'Your 7-day free trial has expired. Please subscribe to a plan to continue using Meesho Auto-Lister.'
      };
    }
  }

  return {
    isValid: false,
    status: user.subscription_status || 'expired',
    daysRemaining: 0,
    message: 'No active subscription or free trial found for this account.'
  };
}

async function subscriptionCheckMiddleware(req, res, next) {
  try {
    const status = await checkSubscriptionStatus(req.user);
    req.subscription = status;

    if (!status.isValid) {
      return res.status(403).json({
        success: false,
        code: 'SUBSCRIPTION_EXPIRED',
        message: status.message,
        subscription: status
      });
    }

    next();
  } catch (error) {
    console.error('Subscription Check Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify subscription status'
    });
  }
}

module.exports = {
  subscriptionCheckMiddleware,
  checkSubscriptionStatus
};
