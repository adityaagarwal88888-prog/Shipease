const express = require("express");
const { protect, authorize } = require("../middleware/authMiddleware");
const { lookupPincode, getStates, getDistricts } = require("../controllers/locationController");

const router = express.Router();
router.get("/pincode/:pincode", protect, authorize("customer"), lookupPincode);
router.get("/states", protect, authorize("customer"), getStates);
router.get("/districts", protect, authorize("customer"), getDistricts);

module.exports = router;
