
const express = require("express");
const router = express.Router();

const {
  protect,
  authorize
} = require("../middleware/authMiddleware");

const {
  createShipment,
  getCustomerShipments,
  getManagerShipments,
  getShipmentById,
  getShipmentRoute,
  getPendingShipments,
  approveShipment,
  rejectShipment,
  getDrivers,
  assignDriver,
  getAssignedShipments,
  updateShipmentStatus
} = require("../controllers/shipmentController");

// Customer: Create shipment
router.post(
  "/",
  protect,
  authorize("customer"),
  createShipment
);

// Customer: View own shipments
router.get("/mine", protect, authorize("customer"), getCustomerShipments);

// Manager/Admin: View shipments in the current management scope (all records; no tenant scope exists yet).
router.get("/", protect, authorize("manager", "admin"), getManagerShipments);

// Manager/Admin: View pending shipments
router.get(
  "/pending",
  protect,
  authorize("manager", "admin"),
  getPendingShipments
);

// Manager/Admin: Approve shipment
router.patch(
  "/:id/approve",
  protect,
  authorize("manager", "admin"),
  approveShipment
);

// Manager/Admin: Reject shipment
router.patch(
  "/:id/reject",
  protect,
  authorize("manager", "admin"),
  rejectShipment
);

// Manager/Admin: View available drivers
router.get(
  "/drivers",
  protect,
  authorize("manager", "admin"),
  getDrivers
);

// Manager/Admin: Assign driver
router.patch(
  "/:id/assign",
  protect,
  authorize("manager", "admin"),
  assignDriver
);

// Driver: View assigned shipments
router.get(
  "/assigned",
  protect,
  authorize("driver"),
  getAssignedShipments
);

// Driver: Update shipment status
router.patch(
  "/:id/status",
  protect,
  authorize("driver"),
  updateShipmentStatus
);

// Shipment details and route are visible only to its customer, assigned driver, or manager/admin.
router.get("/:id/route", protect, authorize("customer", "driver", "manager", "admin"), getShipmentRoute);
router.get("/:id", protect, authorize("customer", "driver", "manager", "admin"), getShipmentById);

module.exports = router;
