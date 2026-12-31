
const pool = require("../config/db");
const { syncQueues } = require("../services/queueSyncService");

// GET ALL ACTIVE SUBSCRIPTIONS
const getAllSubscriptions = async (req, res) => {
  try {
    const [subscriptions] = await pool.query(`
      SELECT
        s.id AS subscription_id,
        r.id AS room_id,
        r.room_number,
        p.id AS package_id,
        p.package_name,
        p.download_mbps,
        p.upload_mbps,
        p.price,
        p.is_default,
        s.start_date,
        s.expires_at,
        s.status
      FROM room_subscriptions s
      JOIN rooms r ON r.id = s.room_id
      JOIN packages p ON p.id = s.package_id
      WHERE s.status = 'active'
      ORDER BY r.room_number ASC
    `);

    res.status(200).json({
      success: true,
      count: subscriptions.length,
      data: subscriptions,
    });
  } catch (error) {
    console.error("Get subscriptions:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve subscriptions",
    });
  }
};

// GET SUBSCRIPTION HISTORY FOR ONE ROOM
const getRoomSubscriptionHistory = async (req, res) => {
  try {
    const { roomId } = req.params;

    if (!Number.isInteger(Number(roomId)) || Number(roomId) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid room ID",
      });
    }

    const [rooms] = await pool.query(
      "SELECT id, room_number FROM rooms WHERE id = ?",
      [roomId]
    );

    if (rooms.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    const [subscriptions] = await pool.query(
      `
      SELECT
        s.id AS subscription_id,
        p.package_name,
        p.download_mbps,
        p.upload_mbps,
        p.price,
        p.is_default,
        s.start_date,
        s.expires_at,
        s.status
      FROM room_subscriptions s
      JOIN packages p ON p.id = s.package_id
      WHERE s.room_id = ?
      ORDER BY s.created_at DESC
      `,
      [roomId]
    );

    res.status(200).json({
      success: true,
      room: rooms[0],
      count: subscriptions.length,
      data: subscriptions,
    });
  } catch (error) {
    console.error("Get subscription history:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve subscription history",
    });
  }
};

// ASSIGN / RENEW / CHANGE ROOM PACKAGE
const assignPackageToRoom = async (req, res) => {
  let connection;

  try {
    const { room_id, package_id } = req.body;

    if (
      !Number.isInteger(Number(room_id)) ||
      Number(room_id) <= 0 ||
      !Number.isInteger(Number(package_id)) ||
      Number(package_id) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid room_id and package_id are required",
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Lock the room to prevent simultaneous package changes.
    const [rooms] = await connection.query(
      "SELECT id, room_number, status FROM rooms WHERE id = ? FOR UPDATE",
      [room_id]
    );

    if (rooms.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    if (rooms[0].status !== "active") {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Cannot assign a package to an inactive room",
      });
    }

    // Only active packages can be assigned.
    const [packages] = await connection.query(
      `
      SELECT *
      FROM packages
      WHERE id = ? AND status = 'active'
      FOR UPDATE
      `,
      [package_id]
    );

    if (packages.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Active package not found",
      });
    }

    const selectedPackage = packages[0];

    // Default package never expires.
    if (
      !selectedPackage.is_default &&
      (!Number.isInteger(Number(selectedPackage.duration_days)) ||
        Number(selectedPackage.duration_days) <= 0)
    ) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Paid package must have a valid duration",
      });
    }

    // Check current active subscriptions.
    const [activeSubscriptions] = await connection.query(
      `
      SELECT id
      FROM room_subscriptions
      WHERE room_id = ? AND status = 'active'
      FOR UPDATE
      `,
      [room_id]
    );

    // Stop if old duplicate data needs to be corrected.
    if (activeSubscriptions.length > 1) {
      await connection.rollback();

      return res.status(409).json({
        success: false,
        message: "This room has multiple active subscriptions. Please correct the database first.",
      });
    }

    // Close the previous active subscription.
    if (activeSubscriptions.length === 1) {
      await connection.query(
        `
        UPDATE room_subscriptions
        SET status = 'cancelled'
        WHERE id = ?
        `,
        [activeSubscriptions[0].id]
      );
    }

    // Create the new subscription.
    let insertResult;

    if (selectedPackage.is_default) {
      [insertResult] = await connection.query(
        `
        INSERT INTO room_subscriptions
        (room_id, package_id, start_date, expires_at, status)
        VALUES (?, ?, NOW(), NULL, 'active')
        `,
        [room_id, package_id]
      );
    } else {
      [insertResult] = await connection.query(
        `
        INSERT INTO room_subscriptions
        (room_id, package_id, start_date, expires_at, status)
        VALUES (
          ?, ?, NOW(),
          DATE_ADD(NOW(), INTERVAL ? DAY),
          'active'
        )
        `,
        [room_id, package_id, selectedPackage.duration_days]
      );
    }

    await connection.commit();

    const router = await syncQueues();

    res.status(201).json({
      success: true,
      message: "Room package assigned successfully",
      routerSynced: router.success,
      data: {
        subscription_id: insertResult.insertId,
        room_id: Number(room_id),
        room_number: rooms[0].room_number,
        package_id: Number(package_id),
        package_name: selectedPackage.package_name,
        download_mbps: selectedPackage.download_mbps,
        upload_mbps: selectedPackage.upload_mbps,
        duration_days: selectedPackage.duration_days,
        expires_at: selectedPackage.is_default ? null : "Calculated by database",
      },
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Assign package:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to assign package",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getAllSubscriptions,
  getRoomSubscriptionHistory,
  assignPackageToRoom,
};
