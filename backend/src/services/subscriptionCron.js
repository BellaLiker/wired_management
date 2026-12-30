
const cron = require("node-cron");

const {
  processExpiredSubscriptions,
} = require("./subscriptionExpirationService");

// Run every minute
const startSubscriptionCron = () => {
  console.log("Subscription expiration scheduler started.");

  cron.schedule("* * * * *", async () => {
    console.log("Checking expired subscriptions...");

    try {
      await processExpiredSubscriptions();
    } catch (error) {
      console.error("Scheduled expiration failed:", error.message);
    }
  });
};

module.exports = startSubscriptionCron;
