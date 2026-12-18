const test = require("node:test");
const assert = require("node:assert/strict");
const Shipment = require("../models/Shipment");
const User = require("../models/User");
const authController = require("../controllers/authController");
const shipmentController = require("../controllers/shipmentController");
const { authorize } = require("../middleware/authMiddleware");

const originals = {
  create: Shipment.create,
  find: Shipment.find,
  findById: Shipment.findById,
  findOne: Shipment.findOne,
  userFindOne: User.findOne,
};

test.afterEach(() => {
  Shipment.create = originals.create;
  Shipment.find = originals.find;
  Shipment.findById = originals.findById;
  Shipment.findOne = originals.findOne;
  User.findOne = originals.userFindOne;
});

function responseRecorder() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function makeShipment(overrides = {}) {
  return {
    _id: "shipment-1",
    customer: "customer-1",
    assignedDriver: null,
    bookingStatus: "pending",
    shipmentStatus: "pending",
    pickupAddress: { name: "Sender", phone: "9876543210", street: "1 MG Road", city: "New Delhi", state: "Delhi", postalCode: "110001", country: "India", coordinates: { latitude: 28.6, longitude: 77.2 } },
    deliveryAddress: { name: "Receiver", phone: "9876543211", street: "2 Park Street", city: "Kolkata", state: "West Bengal", postalCode: "700016", country: "India", coordinates: { latitude: 22.55, longitude: 88.35 } },
    packageDetails: { description: "Documents", weight: 1, quantity: 1, packageType: "document" },
    statusHistory: [],
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    async save() { return this; },
    async populate() { return this; },
    ...overrides,
  };
}

// ----- Authentication -----

test("registration requires all fields", async () => {
  const res = responseRecorder();
  await authController.registerUser({ body: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Name, email and password are required/);
});

test("registration rejects short password", async () => {
  const res = responseRecorder();
  await authController.registerUser({ body: { name: "Test", email: "test@example.com", password: "1234567", phone: "9876543210" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Password must be at least 8 characters/);
});

test("registration rejects password without complexity", async () => {
  const res = responseRecorder();
  await authController.registerUser({ body: { name: "Test", email: "test@example.com", password: "12345678", phone: "9876543210" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Password must contain at least one lowercase letter, one uppercase letter and one digit/);
});

test("registration rejects non-string password", async () => {
  const res = responseRecorder();
  await authController.registerUser({ body: { name: "Test", email: "test@example.com", password: 12345678, phone: "9876543210" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Password must be at least 8 characters/);
});

test("login requires email and password", async () => {
  const res = responseRecorder();
  await authController.loginUser({ body: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Email and password are required/);
});

// ----- Customer: shipment creation -----

test("shipment creation uses authenticated owner and records initial history", async () => {
  let created;
  Shipment.create = async (body) => { created = body; return makeShipment(body); };
  const res = responseRecorder();
  await shipmentController.createShipment({
    user: { _id: "authenticated-customer" },
    body: {
      customer: "attacker-supplied-id",
      pickupAddress: { name: "Sender", phone: "9876543210", street: "1 MG Road", city: "New Delhi", state: "Delhi", postalCode: "110001", country: "India" },
      deliveryAddress: { name: "Receiver", phone: "9876543211", street: "2 Park Street", city: "Kolkata", state: "West Bengal", postalCode: "700016", country: "India" },
      packageDetails: { description: "Documents", weight: 1, quantity: 1, packageType: "document" },
    },
  }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(created.customer, "authenticated-customer");
  assert.notEqual(created.customer, "attacker-supplied-id");
  assert.equal(created.statusHistory[0].status, "pending");
});

test("shipment creation rejects missing required fields", async () => {
  let createCalled = false;
  Shipment.create = async () => { createCalled = true; };
  const res = responseRecorder();
  await shipmentController.createShipment({ user: { _id: "customer-1" }, body: {} }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(createCalled, false);
  assert.match(res.body.message, /Pickup, delivery and package details are required./);
});

test("shipment creation rejects invalid phone number format", async () => {
  Shipment.create = async () => makeShipment();
  const res = responseRecorder();
  await shipmentController.createShipment({ user: { _id: "customer-1" }, body: {
    pickupAddress: { name: "Sender", phone: "987", street: "1 MG Road", city: "New Delhi", state: "Delhi", postalCode: "110001", country: "India" },
    deliveryAddress: { name: "Receiver", phone: "9876543211", street: "2 Park Street", city: "Kolkata", state: "West Bengal", postalCode: "700016", country: "India" },
    packageDetails: { description: "Documents", weight: 1, quantity: 1, packageType: "document" },
  } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /phone number is invalid/);
});

test("shipment creation rejects invalid PIN code", async () => {
  Shipment.create = async () => makeShipment();
  const res = responseRecorder();
  await shipmentController.createShipment({ user: { _id: "customer-1" }, body: {
    pickupAddress: { name: "Sender", phone: "9876543210", street: "1 MG Road", city: "New Delhi", state: "Delhi", postalCode: "11001", country: "India" },
    deliveryAddress: { name: "Receiver", phone: "9876543211", street: "2 Park Street", city: "Kolkata", state: "West Bengal", postalCode: "700016", country: "India" },
    packageDetails: { description: "Documents", weight: 1, quantity: 1, packageType: "document" },
  } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /PIN code must contain exactly six digits./);
});

// ----- Customer: own shipments only -----

test("customer shipment listing queries only the authenticated customer", async () => {
  const records = [makeShipment({ _id: "own", customer: "customer-1" }), makeShipment({ _id: "other", customer: "customer-2" })];
  let ownerFilter;
  Shipment.find = (filter) => {
    ownerFilter = filter.customer;
    return { populate() { return this; }, sort: async () => records.filter((shipment) => shipment.customer === filter.customer) };
  };
  const res = responseRecorder();
  await shipmentController.getCustomerShipments({ user: { _id: "customer-1" } }, res);
  assert.equal(ownerFilter, "customer-1");
  assert.deepEqual(res.body.shipments.map((shipment) => shipment._id), ["own"]);
});

// ----- Customer: cannot access another customer's shipment -----

test("customer cannot access another customer's shipment details", async () => {
  let filter;
  Shipment.findOne = (value) => {
    filter = value;
    // Filter for customer-1; the mock returns null (simulating no match)
    return {
      populate() { return this; },
      then(resolve) { resolve(null); }
    };
  };
  const res = responseRecorder();
  await shipmentController.getShipmentById({ params: { id: "shipment-2" }, user: { _id: "customer-1", role: "customer" } }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(filter.customer, "customer-1");
});

// ----- Manager: role restrictions -----

test("manager can access manager resources", async () => {
  const res = responseRecorder();
  await authorize("manager", "admin")({ user: { role: "manager" } }, res, () => {});
  assert.equal(res.statusCode, 200);
});

test("customer cannot access manager resources", async () => {
  const res = responseRecorder();
  await authorize("manager", "admin")({ user: { role: "customer" } }, res, () => {});
  assert.equal(res.statusCode, 403);
});

test("driver cannot access manager resources", async () => {
  const res = responseRecorder();
  await authorize("manager", "admin")({ user: { role: "driver" } }, res, () => {});
  assert.equal(res.statusCode, 403);
});

// ----- Manager: approval, rejection, assignment -----

test("manager approval records history", async () => {
  const shipment = makeShipment();
  Shipment.findById = async () => shipment;
  const res = responseRecorder();
  await shipmentController.approveShipment({ params: { id: shipment._id }, user: { _id: "manager-1" } }, res);
  assert.equal(shipment.bookingStatus, "approved");
  assert.deepEqual(shipment.statusHistory.map((item) => item.status), ["pending", "approved"]);
});

test("manager rejection records history", async () => {
  const shipment = makeShipment();
  Shipment.findById = async () => shipment;
  const res = responseRecorder();
  await shipmentController.rejectShipment({ params: { id: shipment._id }, body: { reason: "Incorrect address" }, user: { _id: "manager-1" } }, res);
  assert.equal(shipment.rejectionReason, "Incorrect address");
  assert.deepEqual(shipment.statusHistory.map((item) => item.status), ["pending", "rejected"]);
});

test("manager can assign driver to approved shipment", async () => {
  const shipment = makeShipment({ bookingStatus: "approved" });
  Shipment.findById = async () => shipment;
  User.findOne = async () => ({ _id: "driver-1", name: "Driver One" });
  const res = responseRecorder();
  await shipmentController.assignDriver({
    params: { id: shipment._id },
    body: { driverId: "012345678901234567890123" },
    user: { _id: "manager-1" }
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(String(shipment.assignedDriver), "driver-1");
});

test("manager cannot assign driver to pending shipment", async () => {
  const shipment = makeShipment({ bookingStatus: "pending" });
  Shipment.findById = async () => shipment;
  const res = responseRecorder();
  await shipmentController.assignDriver({
    params: { id: shipment._id },
    body: { driverId: "012345678901234567890123" },
    user: { _id: "manager-1" }
  }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Only approved shipments can be assigned/);
});

// ----- Driver: assigned shipments only -----

test("driver can view assigned shipments", async () => {
  const records = [makeShipment({ _id: "own", assignedDriver: "driver-1" }), makeShipment({ _id: "other", assignedDriver: "driver-2" })];
  let filter;
  Shipment.find = (f) => {
    filter = f;
    return { populate() { return this; }, sort: async () => records.filter((s) => s.assignedDriver === filter.assignedDriver) };
  };
  const res = responseRecorder();
  await shipmentController.getAssignedShipments({ user: { _id: "driver-1" } }, res);
  assert.deepEqual(filter.assignedDriver, "driver-1");
  assert.deepEqual(res.body.shipments.map((s) => s._id), ["own"]);
});

// ----- Driver: status transitions -----

test("driver status transitions follow the permitted sequence", async () => {
  const shipment = makeShipment({ bookingStatus: "approved", assignedDriver: "driver-1" });
  Shipment.findOne = async (filter) => {
    assert.equal(filter.assignedDriver, "driver-1");
    return shipment;
  };
  const statuses = ["picked_up", "in_transit", "out_for_delivery", "delivered"];
  for (const status of statuses) {
    const res = responseRecorder();
    await shipmentController.updateShipmentStatus({ params: { id: shipment._id }, body: { status }, user: { _id: "driver-1" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(shipment.shipmentStatus, status);
    assert.equal(shipment.statusHistory.at(-1).status, status);
    assert.ok(shipment.statusHistory.at(-1).timestamp instanceof Date);
  }
  assert.ok(shipment.deliveredAt instanceof Date);
});

test("driver cannot skip status transition", async () => {
  const shipment = makeShipment({ bookingStatus: "approved", shipmentStatus: "pending" });
  Shipment.findOne = async () => shipment;
  const res = responseRecorder();
  await shipmentController.updateShipmentStatus({ params: { id: shipment._id }, body: { status: "out_for_delivery" }, user: { _id: "driver-1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Invalid status update. Next status must be picked_up/);
});

// ----- Edge cases -----

test("invalid shipment ID returns 404", async () => {
  Shipment.findOne = () => ({
    populate() { return this; },
    then(resolve) { resolve(null); }
  });
  const res = responseRecorder();
  await shipmentController.getShipmentById({ params: { id: "invalid-id" }, user: { _id: "customer-1", role: "customer" } }, res);
  assert.equal(res.statusCode, 404);
});

test("invalid status returns 400", async () => {
  const shipment = makeShipment({ bookingStatus: "approved", shipmentStatus: "pending" });
  Shipment.findOne = async () => shipment;
  const res = responseRecorder();
  await shipmentController.updateShipmentStatus({ params: { id: shipment._id }, body: { status: "invalid" }, user: { _id: "driver-1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Invalid status update. Next status must be picked_up/);
});
