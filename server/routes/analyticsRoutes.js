
const express = require("express");
const router = express.Router();

const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const {
  getShipmentAnalytics
} = require("../controllers/analyticsController");

router.get(
  "/shipments",
  protect,
  authorize("manager", "admin"),
  getShipmentAnalytics
);

module.exports = router;
