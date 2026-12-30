
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;
const roomRoutes = require("./routes/roomRoutes");
const packageRoutes = require("./routes/packageRoutes");
const subscriptionRoutes = require("./routes/subscriptionRoutes");
const startSubscriptionCron = require("./services/subscriptionCron");
const mikrotikRoutes = require("./routes/mikrotikRoutes");
// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "LAB-001 Network Management API is running",
    timestamp: new Date().toISOString(),
  });
});
app.use("/api/rooms", roomRoutes);
app.use("/api/packages", packageRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/network/mikrotik", mikrotikRoutes);
// Start server



// app.listen(PORT, () => {
//   console.log(`LAB-001 API running on port ${PORT}`);
// });
app.listen(PORT, () => {
  console.log(`LAB-001 API running on port ${PORT}`);

  // Start automatic subscription expiration
  startSubscriptionCron();
});
