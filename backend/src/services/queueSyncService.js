// Makes the MikroTik speed limits match the database.
// One simple queue per room, named "room-<id>".
const pool = require("../config/db");
const mikrotik = require("./mikrotikRestClient");

// "10M" or "10000000" -> 10000000
const toBits = (value) => {
  const text = String(value).trim();
  const unit = { k: 1e3, M: 1e6, G: 1e9 }[text.slice(-1)];
  return unit ? Number(text.slice(0, -1)) * unit : Number(text);
};

// RouterOS order is upload/download
const sameLimit = (a = "", b = "") => {
  const left = a.split("/").map(toBits);
  const right = b.split("/").map(toBits);
  return left[0] === right[0] && left[1] === right[1];
};

async function getWantedQueues() {
  const [packages] = await pool.query(
    "SELECT download_mbps, upload_mbps FROM packages WHERE is_default = TRUE"
  );
  if (packages.length !== 1) {
    throw new Error("Exactly one default package must exist");
  }
  const fallback = packages[0];

  // An expired package or an inactive room gets the default speed.
  const [rooms] = await pool.query(`
    SELECT r.id, r.room_number, r.subnet, p.download_mbps, p.upload_mbps
    FROM rooms r
    LEFT JOIN room_subscriptions s
      ON s.room_id = r.id
      AND s.status = 'active'
      AND r.status = 'active'
      AND (s.expires_at IS NULL OR s.expires_at > NOW())
    LEFT JOIN packages p ON p.id = s.package_id
    WHERE r.subnet IS NOT NULL AND r.subnet <> ''
  `);

  return rooms.map((room) => {
    const speed = room.download_mbps === null ? fallback : room;
    const bits = (mbps) => Math.round(Number(mbps) * 1e6);

    return {
      name: `room-${room.id}`,
      target: room.subnet,
      "max-limit": `${bits(speed.upload_mbps)}/${bits(speed.download_mbps)}`,
      comment: `Room ${room.room_number} (managed by app)`,
    };
  });
}

async function runSync() {
  const summary = { success: true, created: 0, updated: 0, failed: 0 };

  try {
    const wanted = await getWantedQueues();
    const existing = await mikrotik.call("GET", "/queue/simple");

    for (const queue of wanted) {
      try {
        const current = existing.find((item) => item.name === queue.name);

        if (!current) {
          await mikrotik.call("PUT", "/queue/simple", queue);
          summary.created++;
        } else if (
          current.target !== queue.target ||
          !sameLimit(current["max-limit"], queue["max-limit"])
        ) {
          await mikrotik.call("PATCH", `/queue/simple/${current[".id"]}`, queue);
          summary.updated++;
        }
      } catch (error) {
        console.error(`Queue sync failed for ${queue.name}:`, error.message);
        summary.failed++;
      }
    }

    summary.success = summary.failed === 0;
  } catch (error) {
    // Router offline: the every-minute job will try again.
    console.error("Queue sync failed:", error.message);
    summary.success = false;
  }

  return summary;
}

// Run one sync at a time, so a queue is never created twice.
let chain = Promise.resolve();

function syncQueues() {
  chain = chain.then(runSync);
  return chain;
}

module.exports = { syncQueues };
