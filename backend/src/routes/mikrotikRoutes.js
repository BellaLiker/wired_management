
const express = require("express");
const router = express.Router();

const mikrotikController = require("../controllers/mikrotikController");

// System status
router.get("/status", mikrotikController.getStatus);

// Network interfaces
router.get("/interfaces", mikrotikController.getInterfaces);

// Interface traffic
router.get("/traffic", mikrotikController.getTraffic);

module.exports = router;
