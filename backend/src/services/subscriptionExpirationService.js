
const pool = require("../config/db");

const processExpiredSubscriptions = async () => {
  let processedRooms = 0;
  let expiredSubscriptions = 0;
  let downgradedRooms = 0;
  let skippedRooms = 0;

  try {
    // Find rooms that may have expired paid subscriptions.
    const [candidates] = await pool.query(`
      SELECT DISTINCT room_id
      FROM room_subscriptions
      WHERE status = 'active'
        AND expires_at IS NOT NULL
        AND expires_at <= NOW()
    `);

    for (const candidate of candidates) {
      const connection = await pool.getConnection();

      try {
        await connection.beginTransaction();

        // Lock the room to prevent simultaneous subscription changes.
        const [rooms] = await connection.query(
          "SELECT id, status FROM rooms WHERE id = ? FOR UPDATE",
          [candidate.room_id]
        );

        if (rooms.length === 0) {
          await connection.rollback();
          skippedRooms++;
          continue;
        }

        // Find expired active subscriptions for this room.
        const [expired] = await connection.query(
          `
          SELECT s.id
          FROM room_subscriptions s
          JOIN packages p ON p.id = s.package_id
          WHERE s.room_id = ?
            AND s.status = 'active'
            AND s.expires_at IS NOT NULL
            AND s.expires_at <= NOW()
            AND p.is_default = FALSE
          FOR UPDATE
          `,
          [candidate.room_id]
        );

        if (expired.length === 0) {
          await connection.rollback();
          continue;
        }

        // Mark expired paid subscriptions as expired.
        for (const subscription of expired) {
          await connection.query(
            `
            UPDATE room_subscriptions
            SET status = 'expired'
            WHERE id = ? AND status = 'active'
            `,
            [subscription.id]
          );

          expiredSubscriptions++;
        }

        // Check whether another active subscription remains.
        const [remaining] = await connection.query(
          `
          SELECT COUNT(*) AS total
          FROM room_subscriptions
          WHERE room_id = ? AND status = 'active'
          `,
          [candidate.room_id]
        );

        if (Number(remaining[0].total) > 0) {
          // Do not create another active subscription.
          await connection.commit();
          skippedRooms++;
          continue;
        }

        // Find the active Free Default package.
        const [defaultPackages] = await connection.query(
          `
          SELECT id
          FROM packages
          WHERE is_default = TRUE
            AND status = 'active'
          FOR UPDATE
          `
        );

        if (defaultPackages.length !== 1) {
          throw new Error(
            "Exactly one active Free Default package must exist."
          );
        }

        // Create a non-expiring Free Default subscription.
        await connection.query(
          `
          INSERT INTO room_subscriptions
          (room_id, package_id, start_date, expires_at, status)
          VALUES (?, ?, NOW(), NULL, 'active')
          `,
          [candidate.room_id, defaultPackages[0].id]
        );

        await connection.commit();

        processedRooms++;
        downgradedRooms++;

        console.log(
          `Room ID ${candidate.room_id} automatically downgraded to Free Default.`
        );

      } catch (error) {
        await connection.rollback();

        console.error(
          `Expiration error for room ${candidate.room_id}:`,
          error.message
        );

        skippedRooms++;
      } finally {
        connection.release();
      }
    }

    const summary = {
      success: true,
      checkedRooms: candidates.length,
      processedRooms,
      expiredSubscriptions,
      downgradedRooms,
      skippedRooms,
      checkedAt: new Date().toISOString(),
    };

    console.log("Subscription expiration completed:", summary);

    return summary;

  } catch (error) {
    console.error(
      "Subscription expiration service failed:",
      error.message
    );

    throw error;
  }
};

module.exports = {
  processExpiredSubscriptions,
};
