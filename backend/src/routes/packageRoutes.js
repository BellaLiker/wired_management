
const express = require("express");
const router = express.Router();

const {
  getAllPackages,
  getPackageById,
  createPackage,
  updatePackage,
  updatePackageStatus,
} = require("../controllers/packageController");

// GET all packages
router.get("/", getAllPackages);

// GET package by ID
router.get("/:id", getPackageById);

// CREATE package
router.post("/", createPackage);

// UPDATE package
router.put("/:id", updatePackage);

// ACTIVATE / DEACTIVATE package
router.patch("/:id/status", updatePackageStatus);

module.exports = router;
