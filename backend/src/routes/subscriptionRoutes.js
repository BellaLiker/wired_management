
const express = require("express");
const router = express.Router();

const {
  getAllSubscriptions,
  getRoomSubscriptionHistory,
  assignPackageToRoom,
} = require("../controllers/subscriptionController");

// GET all active subscriptions
router.get("/", getAllSubscriptions);

// GET subscription history for one room
router.get("/room/:roomId", getRoomSubscriptionHistory);

// ASSIGN / RENEW / CHANGE package
router.post("/assign", assignPackageToRoom);

module.exports = router;
