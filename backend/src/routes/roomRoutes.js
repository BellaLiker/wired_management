
const express = require("express");
const router = express.Router();

const {
  getAllRooms,
  getRoomById,
  createRoom,
  updateRoom,
  updateRoomStatus,
  deleteRoom,
} = require("../controllers/roomController");

router.get("/", getAllRooms);
router.get("/:id", getRoomById);
router.post("/", createRoom);
router.put("/:id", updateRoom);
router.patch("/:id/status", updateRoomStatus);
router.delete("/:id", deleteRoom);

module.exports = router;
