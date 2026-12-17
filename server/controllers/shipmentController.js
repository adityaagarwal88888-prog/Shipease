
const Shipment = require("../models/Shipment");
const User = require("../models/User");

// @desc    Create a new shipment booking
// @route   POST /api/shipments
// @access  Customer only
const createShipment = async (req, res) => {
  try {
    const {
      pickupAddress,
      deliveryAddress,
      packageDetails,
      specialInstructions
    } = req.body;

    // Validate required information
    if (!pickupAddress || !deliveryAddress || !packageDetails) {
      return res.status(400).json({
        success: false,
        message: "Pickup, delivery and package details are required."
      });
    }

    const requiredAddressFields = [
      "name",
      "phone",
      "street",
      "city",
      "state",
      "postalCode"
    ];

    for (const [label, address] of [
      ["Pickup", pickupAddress],
      ["Delivery", deliveryAddress]
    ]) {
      if (
        !address ||
        requiredAddressFields.some(
          (field) =>
            typeof address[field] !== "string" ||
            !address[field].trim()
        )
      ) {
        return res.status(400).json({
          success: false,
          message: `${label} address is incomplete.`
        });
      }
    }

    if (
      typeof packageDetails.description !== "string" ||
      !packageDetails.description.trim() ||
      !Number.isFinite(Number(packageDetails.weight)) ||
      Number(packageDetails.weight) < 0.1 ||
      !Number.isInteger(Number(packageDetails.quantity ?? 1)) ||
      Number(packageDetails.quantity ?? 1) < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid package details."
      });
    }

    const shipment = await Shipment.create({
      customer: req.user._id,
      pickupAddress,
      deliveryAddress,
      packageDetails,
      specialInstructions
    });

    return res.status(201).json({
      success: true,
      message: "Shipment booking created successfully.",
      shipment
    });

  } catch (error) {
    console.error("Create shipment error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to create shipment."
    });
  }
};

const getPendingShipments = async (req, res) => {
  try {
    const shipments = await Shipment.find({ bookingStatus: "pending" })
      .populate("customer", "name email phone")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: shipments.length,
      shipments
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to fetch pending shipments."
    });
  }
};

const approveShipment = async (req, res) => {
  try {
    const shipment = await Shipment.findById(req.params.id);

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    if (shipment.bookingStatus !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending shipments can be approved."
      });
    }

    shipment.bookingStatus = "approved";
    await shipment.save();

    res.status(200).json({
      success: true,
      message: "Shipment approved successfully.",
      shipment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to approve shipment."
    });
  }
};

const rejectShipment = async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required."
      });
    }

    const shipment = await Shipment.findById(req.params.id);

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    if (shipment.bookingStatus !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending shipments can be rejected."
      });
    }

    shipment.bookingStatus = "rejected";
    shipment.rejectionReason = reason.trim();
    await shipment.save();

    res.status(200).json({
      success: true,
      message: "Shipment rejected successfully.",
      shipment
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Unable to reject shipment."
    });
  }
};

const getDrivers = async (req, res) => {
  try {
    const drivers = await User.find({
      role: "driver",
      isActive: true
    }).select("name email phone");

    return res.status(200).json({
      success: true,
      count: drivers.length,
      drivers
    });
  } catch (error) {
    console.error("Get drivers error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch drivers."
    });
  }
};

const assignDriver = async (req, res) => {
  try {
    const { driverId } = req.body;

    if (!driverId || !/^[0-9a-fA-F]{24}$/.test(driverId)) {
      return res.status(400).json({
        success: false,
        message: "A valid driver ID is required."
      });
    }

    const shipment = await Shipment.findById(req.params.id);

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Shipment not found."
      });
    }

    if (shipment.bookingStatus !== "approved") {
      return res.status(400).json({
        success: false,
        message: "Only approved shipments can be assigned."
      });
    }

    if (shipment.assignedDriver) {
      return res.status(400).json({
        success: false,
        message: "A driver is already assigned."
      });
    }

    const driver = await User.findOne({
      _id: driverId,
      role: "driver",
      isActive: true
    });

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Active driver not found."
      });
    }

    shipment.assignedDriver = driver._id;
    await shipment.save();

    await shipment.populate("assignedDriver", "name email phone");

    return res.status(200).json({
      success: true,
      message: "Driver assigned successfully.",
      shipment
    });
  } catch (error) {
    console.error("Assign driver error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to assign driver."
    });
  }
};

const getAssignedShipments = async (req, res) => {
  try {
    const shipments = await Shipment.find({
      assignedDriver: req.user._id
    })
      .populate("customer", "name email phone")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: shipments.length,
      shipments
    });
  } catch (error) {
    console.error("Get assigned shipments error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch assigned shipments."
    });
  }
};

const updateShipmentStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const allowedTransitions = {
      pending: "picked_up",
      picked_up: "in_transit",
      in_transit: "out_for_delivery",
      out_for_delivery: "delivered"
    };

    const shipment = await Shipment.findOne({
      _id: req.params.id,
      assignedDriver: req.user._id
    });

    if (!shipment) {
      return res.status(404).json({
        success: false,
        message: "Assigned shipment not found."
      });
    }

    if (shipment.bookingStatus !== "approved") {
      return res.status(400).json({
        success: false,
        message: "Shipment booking is not approved."
      });
    }

    const expectedStatus =
      allowedTransitions[shipment.shipmentStatus];

    if (!expectedStatus || status !== expectedStatus) {
      return res.status(400).json({
        success: false,
        message: `Invalid status update. Next status must be ${expectedStatus || "none"}.`
      });
    }

    shipment.shipmentStatus = status;

    if (status === "delivered") {
      shipment.deliveredAt = new Date();
    }

    await shipment.save();

    return res.status(200).json({
      success: true,
      message: `Shipment status updated to ${status}.`,
      shipment
    });
  } catch (error) {
    console.error("Update shipment status error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to update shipment status."
    });
  }
};


module.exports = {
  createShipment,
    getPendingShipments,
    approveShipment,
    rejectShipment,
    getDrivers,
    assignDriver,
    getAssignedShipments,
    updateShipmentStatus
};
