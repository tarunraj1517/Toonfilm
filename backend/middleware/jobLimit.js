const User = require('../models/User');

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function checkAndReserveDailyJob(userId) {
  const todayIST = getTodayIST();
  let user = await User.findOne({ email: userId });
  if (!user) {
    user = await User.create({ name: 'Demo Creator', email: userId, plan: 'creator', jobsUsedToday: 0, lastResetDateIST: todayIST });
  }
  if (user.lastResetDateIST !== todayIST) {
    user.jobsUsedToday = 0;
    user.lastResetDateIST = todayIST;
  }
  const limits = User.PLAN_LIMITS[user.plan] || User.PLAN_LIMITS.free;
  if (limits.jobsLimit <= 0) {
    return { ok: false, reason: 'Free plan does not include final MP4 rendering. Upgrade to Starter or Creator.' };
  }
  if (user.jobsUsedToday >= limits.jobsLimit) {
    return { ok: false, reason: 'Daily render limit reached. Resets at 12:00 AM IST.' };
  }
  user.jobsUsedToday += 1;
  await user.save();
  return { ok: true, user, remaining: limits.jobsLimit - user.jobsUsedToday };
}

async function refundDailyJob(userId) {
  const user = await User.findOne({ email: userId });
  if (user && user.jobsUsedToday > 0) {
    user.jobsUsedToday -= 1;
    await user.save();
  }
}

module.exports = { checkAndReserveDailyJob, refundDailyJob, getTodayIST };
