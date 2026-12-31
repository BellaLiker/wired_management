
const pool = require("../config/db");
const { syncQueues } = require("../services/queueSyncService");

// ==========================================
// 1. GET ALL ROOMS
// GET /api/rooms
// ==========================================
const getAllRooms = async (req, res) => {
  try {
    const [rooms] = await pool.query(`
      SELECT
        r.id,
        r.room_number,
        r.description,
        r.vlan_id,
        r.subnet,
        r.gateway_ip,
        r.status AS room_status,
        p.id AS package_id,
        p.package_name,
        p.download_mbps,
        p.upload_mbps,
        p.price,
        s.id AS subscription_id,
        s.start_date,
        s.expires_at,
        s.status AS subscription_status
      FROM rooms r
      LEFT JOIN room_subscriptions s
        ON s.room_id = r.id
        AND s.status = 'active'
      LEFT JOIN packages p
        ON p.id = s.package_id
      ORDER BY r.id ASC
    `);

    res.status(200).json({
      success: true,
      count: rooms.length,
      data: rooms,
    });
  } catch (error) {
    console.error("Get all rooms:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve rooms",
    });
  }
};

// ==========================================
// 2. GET ROOM BY ID
// GET /api/rooms/:id
// ==========================================
const getRoomById = async (req, res) => {
  try {
    const { id } = req.params;

    const [rooms] = await pool.query(
      `
      SELECT
        r.*,
        p.id AS package_id,
        p.package_name,
        p.download_mbps,
        p.upload_mbps,
        p.price,
        s.id AS subscription_id,
        s.start_date,
        s.expires_at,
        s.status AS subscription_status
      FROM rooms r
      LEFT JOIN room_subscriptions s
        ON s.room_id = r.id
        AND s.status = 'active'
      LEFT JOIN packages p
        ON p.id = s.package_id
      WHERE r.id = ?
      `,
      [id]
    );

    if (rooms.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    res.status(200).json({
      success: true,
      data: rooms[0],
    });
  } catch (error) {
    console.error("Get room by ID:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve room",
    });
  }
};

// ==========================================
// 3. CREATE ROOM
// POST /api/rooms
// ==========================================
const createRoom = async (req, res) => {
  const connection = await pool.getConnection();

  try {
    const {
      room_number,
      description,
      vlan_id,
      subnet,
      gateway_ip,
    } = req.body;

    if (!room_number || !vlan_id || !subnet || !gateway_ip) {
      return res.status(400).json({
        success: false,
        message: "Room number, VLAN, subnet and gateway are required",
      });
    }

    await connection.beginTransaction();

    const [existing] = await connection.query(
      "SELECT id FROM rooms WHERE room_number = ?",
      [room_number]
    );

    if (existing.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        success: false,
        message: "Room number already exists",
      });
    }

    const [defaultPackages] = await connection.query(
      "SELECT id FROM packages WHERE is_default = TRUE AND status = 'active'"
    );

    if (defaultPackages.length !== 1) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Exactly one active default package must exist",
      });
    }

    const [roomResult] = await connection.query(
      `
      INSERT INTO rooms
      (room_number, description, vlan_id, subnet, gateway_ip)
      VALUES (?, ?, ?, ?, ?)
      `,
      [
        room_number,
        description || null,
        vlan_id,
        subnet,
        gateway_ip,
      ]
    );

    await connection.query(
      `
      INSERT INTO room_subscriptions
      (room_id, package_id, start_date, expires_at, status)
      VALUES (?, ?, NOW(), NULL, 'active')
      `,
      [roomResult.insertId, defaultPackages[0].id]
    );

    await connection.commit();
    syncQueues();

    res.status(201).json({
      success: true,
      message: "Room created with default package",
      room_id: roomResult.insertId,
    });
  } catch (error) {
    await connection.rollback();

    console.error("Create room:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to create room",
    });
  } finally {
    connection.release();
  }
};

// ==========================================
// 4. UPDATE ROOM
// PUT /api/rooms/:id
// ==========================================
const updateRoom = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      room_number,
      description,
      vlan_id,
      subnet,
      gateway_ip,
    } = req.body;

    const [result] = await pool.query(
      `
      UPDATE rooms
      SET
        room_number = COALESCE(?, room_number),
        description = COALESCE(?, description),
        vlan_id = COALESCE(?, vlan_id),
        subnet = COALESCE(?, subnet),
        gateway_ip = COALESCE(?, gateway_ip)
      WHERE id = ?
      `,
      [
        room_number ?? null,
        description ?? null,
        vlan_id ?? null,
        subnet ?? null,
        gateway_ip ?? null,
        id,
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    syncQueues();

    res.status(200).json({
      success: true,
      message: "Room updated successfully",
    });
  } catch (error) {
    console.error("Update room:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to update room",
    });
  }
};

// ==========================================
// 5. CHANGE ROOM STATUS
// PATCH /api/rooms/:id/status
// ==========================================
const updateRoomStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["active", "inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be active or inactive",
      });
    }

    const [result] = await pool.query(
      "UPDATE rooms SET status = ? WHERE id = ?",
      [status, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    syncQueues();

    res.status(200).json({
      success: true,
      message: `Room ${status} successfully`,
    });
  } catch (error) {
    console.error("Update room status:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to update room status",
    });
  }
};

// ==========================================
// 6. DELETE ROOM
// DELETE /api/rooms/:id
// ==========================================
const deleteRoom = async (req, res) => {
  try {
    const { id } = req.params;

    // Prevent deletion if subscription history exists.
    const [subscriptions] = await pool.query(
      "SELECT id FROM room_subscriptions WHERE room_id = ? LIMIT 1",
      [id]
    );

    if (subscriptions.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Room has subscription history. Set it inactive instead.",
      });
    }

    const [result] = await pool.query(
      "DELETE FROM rooms WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Room deleted successfully",
    });
  } catch (error) {
    console.error("Delete room:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to delete room",
    });
  }
};

// ==========================================
// EXPORT CONTROLLERS
// ==========================================
module.exports = {
  getAllRooms,
  getRoomById,
  createRoom,
  updateRoom,
  updateRoomStatus,
  deleteRoom,
};
