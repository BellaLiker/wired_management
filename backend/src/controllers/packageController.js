
const pool = require("../config/db");
const { syncQueues } = require("../services/queueSyncService");

// GET ALL PACKAGES
const getAllPackages = async (req, res) => {
  try {
    const [packages] = await pool.query(`
      SELECT
        id,
        package_name,
        download_mbps,
        upload_mbps,
        price,
        duration_days,
        is_default,
        status,
        created_at
      FROM packages
      ORDER BY is_default DESC, price ASC
    `);

    res.status(200).json({
      success: true,
      count: packages.length,
      data: packages,
    });
  } catch (error) {
    console.error("Get packages:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve packages",
    });
  }
};

// GET PACKAGE BY ID
const getPackageById = async (req, res) => {
  try {
    const { id } = req.params;

    const [packages] = await pool.query(
      "SELECT * FROM packages WHERE id = ?",
      [id]
    );

    if (packages.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Package not found",
      });
    }

    res.status(200).json({
      success: true,
      data: packages[0],
    });
  } catch (error) {
    console.error("Get package:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve package",
    });
  }
};

// CREATE PACKAGE
const createPackage = async (req, res) => {
  try {
    const {
      package_name,
      download_mbps,
      upload_mbps,
      price,
      duration_days,
    } = req.body;

    if (
      !package_name ||
      download_mbps === undefined ||
      upload_mbps === undefined ||
      price === undefined ||
      duration_days === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "All package fields are required",
      });
    }

    if (
      !Number.isFinite(Number(download_mbps)) ||
      !Number.isFinite(Number(upload_mbps)) ||
      !Number.isFinite(Number(price)) ||
      Number(download_mbps) <= 0 ||
      Number(upload_mbps) <= 0 ||
      Number(price) < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid speed or price values",
      });
    }

    if (
      !Number.isInteger(Number(duration_days)) ||
      Number(duration_days) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Paid package duration must be a positive number of days",
      });
    }

    const [existing] = await pool.query(
      "SELECT id FROM packages WHERE package_name = ?",
      [package_name.trim()]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Package name already exists",
      });
    }

    const [result] = await pool.query(
      `
      INSERT INTO packages
      (
        package_name,
        download_mbps,
        upload_mbps,
        price,
        duration_days,
        is_default
      )
      VALUES (?, ?, ?, ?, ?, FALSE)
      `,
      [
        package_name.trim(),
        Number(download_mbps),
        Number(upload_mbps),
        Number(price),
        Number(duration_days),
      ]
    );

    res.status(201).json({
      success: true,
      message: "Package created successfully",
      package_id: result.insertId,
    });
  } catch (error) {
    console.error("Create package:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to create package",
    });
  }
};

// UPDATE PACKAGE
const updatePackage = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      package_name,
      download_mbps,
      upload_mbps,
      price,
      duration_days,
    } = req.body;

    const [existing] = await pool.query(
      "SELECT * FROM packages WHERE id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Package not found",
      });
    }

    const currentPackage = existing[0];

    if (
      currentPackage.is_default &&
      duration_days !== undefined &&
      duration_days !== null
    ) {
      return res.status(400).json({
        success: false,
        message: "Default package must never expire",
      });
    }

    if (
      download_mbps !== undefined &&
      (!Number.isFinite(Number(download_mbps)) ||
        Number(download_mbps) <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Download speed must be greater than zero",
      });
    }

    if (
      upload_mbps !== undefined &&
      (!Number.isFinite(Number(upload_mbps)) ||
        Number(upload_mbps) <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Upload speed must be greater than zero",
      });
    }

    if (
      price !== undefined &&
      (!Number.isFinite(Number(price)) || Number(price) < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Price cannot be negative",
      });
    }

    const finalDuration =
      duration_days === undefined
        ? currentPackage.duration_days
        : duration_days;

    if (
      !currentPackage.is_default &&
      (!Number.isInteger(Number(finalDuration)) ||
        Number(finalDuration) <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Paid package must have a valid duration",
      });
    }

    await pool.query(
      `
      UPDATE packages
      SET
        package_name = COALESCE(?, package_name),
        download_mbps = COALESCE(?, download_mbps),
        upload_mbps = COALESCE(?, upload_mbps),
        price = COALESCE(?, price),
        duration_days = ?
      WHERE id = ?
      `,
      [
        package_name?.trim() || null,
        download_mbps ?? null,
        upload_mbps ?? null,
        price ?? null,
        finalDuration,
        id,
      ]
    );

    syncQueues();

    res.status(200).json({
      success: true,
      message: "Package updated successfully",
    });
  } catch (error) {
    console.error("Update package:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to update package",
    });
  }
};

// CHANGE PACKAGE STATUS
const updatePackageStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be active or inactive",
      });
    }

    const [packages] = await pool.query(
      "SELECT is_default FROM packages WHERE id = ?",
      [id]
    );

    if (packages.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Package not found",
      });
    }

    if (packages[0].is_default && status === "inactive") {
      return res.status(400).json({
        success: false,
        message: "Default package cannot be deactivated",
      });
    }

    await pool.query(
      "UPDATE packages SET status = ? WHERE id = ?",
      [status, id]
    );

    res.status(200).json({
      success: true,
      message: `Package ${status} successfully`,
    });
  } catch (error) {
    console.error("Update package status:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to update package status",
    });
  }
};

// EXPORT CONTROLLERS
module.exports = {
  getAllPackages,
  getPackageById,
  createPackage,
  updatePackage,
  updatePackageStatus,
};
