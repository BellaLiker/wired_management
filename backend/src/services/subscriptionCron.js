const cron = require("node-cron");

const {
  processExpiredSubscriptions,
} = require("./subscriptionExpirationService");
const { syncQueues } = require("./queueSyncService");

const runJob = async () => {
  try {
    await processExpiredSubscriptions();
  } catch (error) {
    console.error("Scheduled expiration failed:", error.message);
  }

  // Always sync: this also repairs the router after it was offline.
  await syncQueues();
};

// Run at startup, then every minute
const startSubscriptionCron = () => {
  console.log("Subscription expiration scheduler started.");
  runJob();
  cron.schedule("* * * * *", runJob);
};

module.exports = startSubscriptionCron;
