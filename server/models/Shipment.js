
const mongoose = require("mongoose");
const crypto = require("crypto");

const addressSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    phone: {
      type: String,
      required: true,
      trim: true
    },
    street: {
      type: String,
      required: true,
      trim: true
    },
    city: {
      type: String,
      required: true,
      trim: true
    },
    state: {
      type: String,
      required: true,
      trim: true
    },
    postalCode: {
      type: String,
      required: true,
      trim: true
    },
    country: {
      type: String,
      default: "India"
    }
  },
  { _id: false }
);

const shipmentSchema = new mongoose.Schema(
  {
    // Unique shipment tracking number
    trackingId: {
      type: String,
      unique: true,
      index: true
    },

    // Customer who created the booking
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    pickupAddress: {
      type: addressSchema,
      required: true
    },

    deliveryAddress: {
      type: addressSchema,
      required: true
    },

    packageDetails: {
      description: {
        type: String,
        required: true,
        trim: true
      },
      weight: {
        type: Number,
        required: true,
        min: 0.1
      },
      quantity: {
        type: Number,
        default: 1,
        min: 1
      },
      packageType: {
        type: String,
        enum: ["document", "parcel", "box", "fragile", "other"],
        default: "parcel"
      }
    },

    // Booking approval by manager
    bookingStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending"
    },

    // Actual shipment progress
    shipmentStatus: {
      type: String,
      enum: [
        "pending",
        "picked_up",
        "in_transit",
        "out_for_delivery",
        "delivered",
        "cancelled",
        "exception"
      ],
      default: "pending"
    },

    assignedDriver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },

    estimatedDelivery: {
      type: Date,
      default: null
    },

    deliveredAt: {
      type: Date,
      default: null
    },

    rejectionReason: {
      type: String,
      default: null,
      trim: true
    },

    specialInstructions: {
      type: String,
      trim: true,
      maxlength: 500
    }
  },
  {
    timestamps: true
  }
);

// Generate a unique tracking ID before validation
shipmentSchema.pre("validate", function () {
  if (!this.trackingId) {
    this.trackingId = `SHP-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  }
});

const Shipment = mongoose.model("Shipment", shipmentSchema);

module.exports = Shipment;
