// Unlimited testing mode — daily render limit disabled for development & QA
async function checkAndReserveDailyJob() {
  return { ok: true, remaining: 9999 };
}

async function refundDailyJob() {
  return { ok: true };
}

module.exports = { checkAndReserveDailyJob, refundDailyJob };
