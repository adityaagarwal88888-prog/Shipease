const test = require("node:test");
const assert = require("node:assert/strict");
const Shipment = require("../models/Shipment");
const User = require("../models/User");
const shipmentController = require("../controllers/shipmentController");
const { lookupPincode } = require("../controllers/locationController");
const { authorize } = require("../middleware/authMiddleware");
const { geocodeAddress } = require("../services/geocodingService");

const originals = {
  create: Shipment.create,
  find: Shipment.find,
  findById: Shipment.findById,
  findOne: Shipment.findOne,
  userFindOne: User.findOne,
  fetch: global.fetch,
};

test.afterEach(() => {
  Shipment.create = originals.create;
  Shipment.find = originals.find;
  Shipment.findById = originals.findById;
  Shipment.findOne = originals.findOne;
  User.findOne = originals.userFindOne;
  global.fetch = originals.fetch;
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

test("PIN lookup validates six digits and returns all post offices", async () => {
  let requestedUrl = "";
  global.fetch = async (url) => {
    requestedUrl = String(url);
    return { ok: true, json: async () => [{ Status: "Success", PostOffice: [
      { Name: "Baroda House", District: "New Delhi", State: "Delhi", Pincode: "110001" },
      { Name: "New Delhi GPO", District: "New Delhi", State: "Delhi", Pincode: "110001" },
    ] }] };
  };
  const res = responseRecorder();
  await lookupPincode({ params: { pincode: "110001" } }, res);
  assert.match(requestedUrl, /api\.postalpincode\.in\/pincode\/110001/);
  assert.equal(res.body.locations.length, 2);
  assert.equal(res.body.locations[0].district, "New Delhi");

  const invalid = responseRecorder();
  await lookupPincode({ params: { pincode: "123" } }, invalid);
  assert.equal(invalid.statusCode, 400);

  global.fetch = async () => { throw new Error("provider unavailable"); };
  const unavailable = responseRecorder();
  await lookupPincode({ params: { pincode: "110001" } }, unavailable);
  assert.equal(unavailable.statusCode, 502);
  assert.match(unavailable.body.message, /unavailable/i);
});

test("role authorization rejects a customer from manager resources", () => {
  const res = responseRecorder();
  let nextCalled = false;
  authorize("manager", "admin")({ user: { role: "customer" } }, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("shipment creation uses authenticated owner and records initial history", async () => {
  let created;
  Shipment.create = async (body) => { created = body; return makeShipment(body); };
  global.fetch = async () => ({ ok: true, json: async () => [{ lat: "28.6", lon: "77.2" }] });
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
  assert.ok(created.pickupAddress.coordinates);
});

test("shipment creation rejects malformed PIN codes before geocoding or persistence", async () => {
  let createCalled = false;
  Shipment.create = async () => { createCalled = true; };
  const address = { name: "Sender", phone: "9876543210", street: "1 MG Road", city: "New Delhi", state: "Delhi", postalCode: "11001" };
  const res = responseRecorder();
  await shipmentController.createShipment({ user: { _id: "customer-1" }, body: {
    pickupAddress: address,
    deliveryAddress: { ...address, postalCode: "110001" },
    packageDetails: { description: "Documents", weight: 1, quantity: 1 },
  } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(createCalled, false);
});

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

test("manager approval, rejection and assignment record history", async () => {
  let shipment = makeShipment();
  Shipment.findById = async () => shipment;
  let res = responseRecorder();
  await shipmentController.approveShipment({ params: { id: shipment._id }, user: { _id: "manager-1" } }, res);
  assert.equal(shipment.bookingStatus, "approved");
  assert.deepEqual(shipment.statusHistory.map((item) => item.status), ["pending", "approved"]);

  shipment = makeShipment();
  res = responseRecorder();
  await shipmentController.rejectShipment({ params: { id: shipment._id }, body: { reason: "Incorrect address" }, user: { _id: "manager-1" } }, res);
  assert.equal(shipment.rejectionReason, "Incorrect address");
  assert.deepEqual(shipment.statusHistory.map((item) => item.status), ["pending", "rejected"]);

  shipment = makeShipment({ bookingStatus: "approved" });
  Shipment.findById = async () => shipment;
  User.findOne = async () => ({ _id: "driver-1", name: "Driver One" });
  res = responseRecorder();
  await shipmentController.assignDriver({ params: { id: shipment._id }, body: { driverId: "012345678901234567890123" }, user: { _id: "manager-1" } }, res);
  assert.equal(String(shipment.assignedDriver), "driver-1");
  assert.deepEqual(shipment.statusHistory.map((item) => item.status), ["approved", "assigned"]);
});

test("driver status transitions follow the permitted sequence and create timestamps", async () => {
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
  const invalid = responseRecorder();
  await shipmentController.updateShipmentStatus({ params: { id: shipment._id }, body: { status: "picked_up" }, user: { _id: "driver-1" } }, invalid);
  assert.equal(invalid.statusCode, 400);
});

test("tracking details and route are restricted to the owner and return history/route", async () => {
  const shipment = makeShipment({ customer: "customer-1", statusHistory: [{ status: "pending", timestamp: new Date() }] });
  let filter;
  Shipment.findOne = (value) => {
    filter = value;
    return { populate() { return this; }, then(resolve) { resolve(value.customer && value.customer !== shipment.customer ? null : shipment); } };
  };
  let res = responseRecorder();
  await shipmentController.getShipmentById({ params: { id: shipment._id }, user: { _id: "customer-1", role: "customer" } }, res);
  assert.equal(filter.customer, "customer-1");
  assert.equal(res.body.shipment.statusHistory.length, 1);

  const unauthorized = responseRecorder();
  await shipmentController.getShipmentById({ params: { id: shipment._id }, user: { _id: "customer-2", role: "customer" } }, unauthorized);
  assert.equal(unauthorized.statusCode, 404);
  assert.equal(filter.customer, "customer-2");

  global.fetch = async () => ({ ok: true, json: async () => ({ code: "Ok", routes: [{ distance: 1000, duration: 120, geometry: { coordinates: [[77.2, 28.6], [80, 25], [88.35, 22.55]] } }] }) });
  res = responseRecorder();
  await shipmentController.getShipmentRoute({ params: { id: shipment._id }, user: { _id: "customer-1", role: "customer" } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.route.coordinates[0], [28.6, 77.2]);
});

test("shipment detail geocodes missing coordinates, saves them, and returns them", async () => {
  let saveCalls = 0;
  const shipment = makeShipment({
    pickupAddress: { ...makeShipment().pickupAddress, street: "Unique Test Street 881", locality: "Aundh", city: "Pune", state: "Maharashtra", postalCode: "410506", coordinates: null },
    deliveryAddress: { ...makeShipment().deliveryAddress, street: "Unique Test Road 882", locality: "Alipurduar", city: "Alipurduar", state: "West Bengal", postalCode: "736182", coordinates: null },
    async save() { saveCalls += 1; return this; },
  });
  Shipment.findOne = () => ({
    populate() { return this; },
    then(resolve) { resolve(shipment); },
  });
  global.fetch = async () => ({ ok: true, json: async () => [{ lat: "19.2", lon: "73.3", address: { country_code: "in" } }] });

  const res = responseRecorder();
  await shipmentController.getShipmentById({ params: { id: shipment._id }, user: { role: "manager" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(saveCalls, 1);
  assert.deepEqual(res.body.shipment.pickupAddress.coordinates, { latitude: 19.2, longitude: 73.3 });
  assert.deepEqual(res.body.shipment.deliveryAddress.coordinates, { latitude: 19.2, longitude: 73.3 });
});

test("geocoding broadens the address query and rejects a different returned PIN", async () => {
  const requestedQueries = [];
  let call = 0;
  global.fetch = async (url) => {
    requestedQueries.push(new URL(url).searchParams.get("q"));
    call += 1;
    const bodies = [
      [],
      [{ lat: "18.5213738", lon: "73.8545071", address: { postcode: "411001", country_code: "in" } }],
      [{ lat: "18.5900", lon: "73.7800", address: { postcode: "410506", country_code: "in" } }],
    ];
    return { ok: true, json: async () => bodies[call - 1] };
  };
  const coordinates = await geocodeAddress({
    street: "Unique Map Test Street 7791",
    locality: "Aundh",
    city: "Pune",
    state: "Maharashtra",
    postalCode: "410506",
    country: "India",
  });
  assert.deepEqual(coordinates, { latitude: 18.59, longitude: 73.78 });
  assert.match(requestedQueries[0], /Unique Map Test Street 7791, Aundh, Pune, Maharashtra, 410506, India/);
  assert.match(requestedQueries[1], /Aundh, Pune, Maharashtra, 410506, India/);
  assert.match(requestedQueries[2], /Pune, Maharashtra, 410506, India/);
});

test("missing coordinates remain a graceful map state and route provider failure is reported", async () => {
  const shipment = makeShipment({
    pickupAddress: { name: "Sender", street: "Unindexed Road", city: "Unknown Town", state: "Unknown State", postalCode: "000001", coordinates: null },
    deliveryAddress: { name: "Receiver", street: "Unmapped Lane", city: "Other Town", state: "Unknown State", postalCode: "000002", coordinates: null },
  });
  Shipment.findOne = (filter) => ({
    populate() { return this; },
    then(resolve) { resolve(filter.customer && filter.customer !== shipment.customer ? null : shipment); },
  });
  let geocoderCalls = 0;
  global.fetch = async () => {
    geocoderCalls += 1;
    return { ok: true, json: async () => [] };
  };

  let res = responseRecorder();
  await shipmentController.getShipmentById({ params: { id: shipment._id }, user: { role: "manager" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(shipment.pickupAddress.coordinates, null);
  assert.equal(shipment.deliveryAddress.coordinates, null);

  res = responseRecorder();
  await shipmentController.getShipmentRoute({ params: { id: shipment._id }, user: { role: "manager" } }, res);
  assert.equal(res.statusCode, 422);
  assert.equal(geocoderCalls, 4, "unresolved results are cached after both unique address queries return empty");

  const locatedShipment = makeShipment({
    assignedDriver: "driver-1",
    pickupAddress: { ...makeShipment().pickupAddress, coordinates: { latitude: 27.123, longitude: 77.321 } },
    deliveryAddress: { ...makeShipment().deliveryAddress, coordinates: { latitude: 26.55, longitude: 81.8 } },
  });
  Shipment.findOne = async () => locatedShipment;
  global.fetch = async () => { throw new Error("routing service unavailable"); };
  res = responseRecorder();
  await shipmentController.getShipmentRoute({ params: { id: locatedShipment._id }, user: { role: "driver", _id: "driver-1" } }, res);
  assert.equal(res.statusCode, 502);
  assert.match(res.body.message, /route service is unavailable/i);
});
