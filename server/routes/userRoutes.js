
const express = require("express");
const router = express.Router();

const { protect, authorize } = require("../middleware/authMiddleware");

// Any authenticated user
router.get("/profile", protect, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Profile accessed successfully",
    user: req.user
  });
});

// Only managers and admins
router.get(
  "/management",
  protect,
  authorize("manager", "admin"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Management access granted"
    });
  }
);

module.exports = router;
