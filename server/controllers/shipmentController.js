
const Shipment = require("../models/Shipment");
const User = require("../models/User");
const notificationService = require("../services/notificationService");
const { geocodeAddress, getDrivingRoute } = require("../services/geocodingService");

const notifyShipmentRecipients = async (action, shipment, ...args) => {
  try {
    await notificationService[action](shipment, ...args);
  } catch (error) {
    console.error(`Shipment notification failed (${action}) for ${shipment.trackingId || shipment._id}:`, error.message);
  }
};

const recordStatus = (shipment, status, user, note = "") => {
  shipment.statusHistory.push({ status, timestamp: new Date(), updatedBy: user?._id || null, note });
};

const seedLegacyStatusHistory = (shipment) => {
  if (shipment.statusHistory?.length) return;
  const status = shipment.bookingStatus === "rejected"
    ? "rejected"
    : shipment.shipmentStatus !== "pending"
      ? shipment.shipmentStatus
      : shipment.assignedDriver
        ? "assigned"
        : shipment.bookingStatus === "approved"
          ? "approved"
          : "pending";
  shipment.statusHistory.push({
    status,
    timestamp: shipment.updatedAt || shipment.createdAt || new Date(),
    updatedBy: null,
    note: "Existing status; earlier history was not recorded.",
  });
};

const coordinatesAvailable = (address) => Number.isFinite(address?.coordinates?.latitude) && Number.isFinite(address?.coordinates?.longitude);

const ensureShipmentCoordinates = async (shipment) => {
  let changed = false;
  for (const address of [shipment.pickupAddress, shipment.deliveryAddress]) {
    if (coordinatesAvailable(address)) continue;
    try {
      const coordinates = await geocodeAddress(address);
      if (coordinates) {
        address.coordinates = coordinates;
        changed = true;
      }
    } catch (error) {
      console.error("Shipment address geocoding error:", error.message);
    }
  }
  if (changed) {
    await shipment.save();
    console.info(`Saved resolved map coordinates for shipment ${shipment.trackingId || shipment._id}.`);
  }
  return shipment;
};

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
      if (!/^\d{6}$/.test(address.postalCode)) {
        return res.status(400).json({ success: false, message: `${label} PIN code must contain exactly six digits.` });
      }
      if (!/^[+\d()\s.-]{7,20}$/.test(address.phone)) {
        return res.status(400).json({ success: false, message: `${label} phone number is invalid.` });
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

    if (packageDetails.packageType && !["document", "parcel", "box", "fragile", "other"].includes(packageDetails.packageType)) {
      return res.status(400).json({ success: false, message: "Please provide a valid package type." });
    }
    if (specialInstructions != null && (typeof specialInstructions !== "string" || specialInstructions.length > 500)) {
      return res.status(400).json({ success: false, message: "Special instructions must be 500 characters or fewer." });
    }

    const [pickupCoordinates, deliveryCoordinates] = await Promise.all([
      geocodeAddress(pickupAddress).catch((error) => {
        console.error("Pickup geocoding error:", error.message);
        return null;
      }),
      geocodeAddress(deliveryAddress).catch((error) => {
        console.error("Delivery geocoding error:", error.message);
        return null;
      }),
    ]);
    const shipment = await Shipment.create({
      customer: req.user._id,
      pickupAddress: { ...pickupAddress, coordinates: pickupCoordinates },
      deliveryAddress: { ...deliveryAddress, coordinates: deliveryCoordinates },
      packageDetails,
      specialInstructions,
      statusHistory: [{ status: "pending", timestamp: new Date(), updatedBy: req.user._id, note: "Booking created" }],
    });
    await notifyShipmentRecipients("createShipmentNotification", shipment);

    return res.status(201).json({
      success: true,
      message: "Shipment booking created successfully.",
      shipment
    });

  } catch (error) {
    console.error("Create shipment error:", error.message);

    if (error.name === "ValidationError") {
      return res.status(400).json({ success: false, message: error.message });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create shipment."
    });
  }
};

// @desc    List shipments belonging to the authenticated customer
// @route   GET /api/shipments/mine
// @access  Customer only
const getCustomerShipments = async (req, res) => {
  try {
    const shipments = await Shipment.find({ customer: req.user._id })
      .populate("assignedDriver", "name email phone")
      .sort({ createdAt: -1 });
    return res.status(200).json({ success: true, count: shipments.length, shipments });
  } catch (error) {
    console.error("Get customer shipments error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to fetch your shipments." });
  }
};


const getManagerShipments = async (req, res) => {
  try {
    const {
      search = "",
      bookingStatus = "",
      shipmentStatus = "",
      driverId = "",
      page = "1",
      limit = "10"
    } = req.query;

    const validBookingStatuses = [
      "pending",
      "approved",
      "rejected"
    ];

    const validShipmentStatuses = [
      "pending",
      "picked_up",
      "in_transit",
      "out_for_delivery",
      "delivered",
      "cancelled",
      "exception"
    ];

    if (
      bookingStatus &&
      !validBookingStatuses.includes(bookingStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking status."
      });
    }

    if (
      shipmentStatus &&
      !validShipmentStatuses.includes(shipmentStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid shipment status."
      });
    }

    const currentPage = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, parseInt(limit, 10) || 10)
    );

    const filter = {};

    if (bookingStatus) {
      filter.bookingStatus = bookingStatus;
    }

    if (shipmentStatus) {
      filter.shipmentStatus = shipmentStatus;
    }

    if (driverId) {
      if (!/^[0-9a-fA-F]{24}$/.test(driverId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid driver ID."
        });
      }

      filter.assignedDriver = driverId;
    }

    const trimmedSearch = search.trim();

    if (trimmedSearch) {
      const escapedSearch = trimmedSearch.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const matchingCustomers = await User.find({
        role: "customer",
        name: { $regex: escapedSearch, $options: "i" }
      }).distinct("_id");

      filter.$or = [
        {
          trackingId: {
            $regex: escapedSearch,
            $options: "i"
          }
        },
        {
          customer: { $in: matchingCustomers }
        }
      ];
    }

    const total = await Shipment.countDocuments(filter);

    const shipments = await Shipment.find(filter)
      .populate("customer", "name email phone")
      .populate("assignedDriver", "name email phone")
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize);

    return res.status(200).json({
      success: true,
      count: shipments.length,
      total,
      page: currentPage,
      pages: Math.ceil(total / pageSize),
      shipments
    });
  } catch (error) {
    console.error("Get manager shipments error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch shipments."
    });
  }
};

const getShipmentById = async (req, res) => {
  try {
    let filter = { _id: req.params.id };
    if (req.user.role === "customer") filter.customer = req.user._id;
    if (req.user.role === "driver") filter.assignedDriver = req.user._id;
    const shipment = await Shipment.findOne(filter)
      .populate("customer", "name email phone")
      .populate("assignedDriver", "name email phone")
      .populate("statusHistory.updatedBy", "name role");
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    await ensureShipmentCoordinates(shipment);
    return res.status(200).json({ success: true, shipment });
  } catch (error) {
    console.error("Get shipment details error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to fetch shipment details." });
  }
};

const getShipmentRoute = async (req, res) => {
  try {
    let filter = { _id: req.params.id };
    if (req.user.role === "customer") filter.customer = req.user._id;
    if (req.user.role === "driver") filter.assignedDriver = req.user._id;
    const shipment = await Shipment.findOne(filter);
    if (!shipment) return res.status(404).json({ success: false, message: "Shipment not found." });
    await ensureShipmentCoordinates(shipment);
    if (!coordinatesAvailable(shipment.pickupAddress) || !coordinatesAvailable(shipment.deliveryAddress)) {
      return res.status(422).json({ success: false, message: "A pickup or delivery address could not be located." });
    }
    const route = await getDrivingRoute(shipment.pickupAddress.coordinates, shipment.deliveryAddress.coordinates);
    if (!route) return res.status(404).json({ success: false, message: "No driving route was found for these locations." });
    return res.status(200).json({ success: true, route });
  } catch (error) {
    console.error("Shipment route lookup error:", error.message);
    return res.status(502).json({ success: false, message: "Route service is unavailable. Shipment locations are still shown on the map." });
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

    seedLegacyStatusHistory(shipment);
    shipment.bookingStatus = "approved";
    recordStatus(shipment, "approved", req.user, "Booking approved");
    await shipment.save();
    await notifyShipmentRecipients("createShipmentApprovalNotification", shipment, req.user);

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

    if (typeof reason !== "string" || !reason.trim() || reason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required and must be 500 characters or fewer."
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

    seedLegacyStatusHistory(shipment);
    shipment.bookingStatus = "rejected";
    shipment.rejectionReason = reason.trim();
    recordStatus(shipment, "rejected", req.user, reason.trim());
    await shipment.save();
    await notifyShipmentRecipients("createShipmentRejectionNotification", shipment, req.user, reason.trim());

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

    if (shipment.assignedDriver?.toString().toLowerCase() === driverId.toLowerCase()) {
      return res.status(400).json({
        success: false,
        message: "This driver is already assigned to the shipment."
      });
    }
    if (shipment.assignedDriver && shipment.shipmentStatus !== "pending") {
      return res.status(400).json({
        success: false,
        message: "A driver cannot be reassigned after shipment progress has started."
      });
    }

    const previousDriver = shipment.assignedDriver
      ? await User.findById(shipment.assignedDriver)
      : null;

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

    seedLegacyStatusHistory(shipment);
    shipment.assignedDriver = driver._id;
    recordStatus(
      shipment,
      "assigned",
      req.user,
      previousDriver
        ? `Reassigned from ${previousDriver.name} to ${driver.name}`
        : `Assigned to ${driver.name}`
    );
    await shipment.save();
    await notifyShipmentRecipients("createShipmentDriverAssignmentNotification", shipment, driver, previousDriver);

    await shipment.populate("assignedDriver", "name email phone");

    return res.status(200).json({
      success: true,
      message: previousDriver ? "Driver reassigned successfully." : "Driver assigned successfully.",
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

    seedLegacyStatusHistory(shipment);
    shipment.shipmentStatus = status;
    recordStatus(shipment, status, req.user);

    if (status === "delivered") {
      shipment.deliveredAt = new Date();
    }

    await shipment.save();

    if (status === "delivered") {
      await notifyShipmentRecipients("createShipmentDeliveredNotification", shipment, req.user);
    } else {
      await notifyShipmentRecipients("createShipmentStatusUpdateNotification", shipment, req.user);
    }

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
};
