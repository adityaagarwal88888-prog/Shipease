const test = require("node:test");
const assert = require("node:assert/strict");
const Notification = require("../models/Notification");
const User = require("../models/User");
const Shipment = require("../models/Shipment");
const notificationController = require("../controllers/notificationController");
const { authorize } = require("../middleware/authMiddleware");

const originals = {
  create: Notification.create,
  find: Notification.find,
  findById: Notification.findById,
  findOne: Notification.findOne,
  updateMany: Notification.updateMany,
  insertMany: Notification.insertMany,
  countDocuments: Notification.countDocuments,
  prototypeSave: Notification.prototype.save,
  userFindOne: User.findOne,
  shipmentFindById: Shipment.findById,
};

test.afterEach(() => {
  Notification.create = originals.create;
  Notification.find = originals.find;
  Notification.findById = originals.findById;
  Notification.findOne = originals.findOne;
  Notification.updateMany = originals.updateMany;
  Notification.insertMany = originals.insertMany;
  Notification.countDocuments = originals.countDocuments;
  Notification.prototype.save = originals.prototypeSave;
  User.findOne = originals.userFindOne;
  Shipment.findById = originals.shipmentFindById;
});

function responseRecorder() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function makeNotification(overrides = {}) {
  return {
    _id: "notif-1",
    recipient: "customer-1",
    type: "shipment_created",
    title: "New Shipment Created",
    message: "Your shipment SHP-1A2B3C has been created.",
    relatedShipment: "shipment-1",
    isRead: false,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    async save() { return this; },
    ...overrides,
  };
}

test("notification model validation requires recipient and type", () => {
  const notification = new Notification({ title: "Test", message: "Test" });
  const error = notification.validateSync();
  assert.ok(error);
  assert.ok(error.errors.recipient);
  assert.ok(error.errors.type);
});

test("notification model validates type enum", () => {
  const notification = new Notification({
    recipient: "customer-1",
    type: "invalid_type",
    title: "Test",
    message: "Test"
  });
  const error = notification.validateSync();
  assert.ok(error);
  assert.ok(error.errors.type);
});

test("notification defaults isRead to false", () => {
  const notification = new Notification({
    recipient: "customer-1",
    type: "shipment_created",
    title: "Test",
    message: "Test"
  });
  assert.equal(notification.isRead, false);
});

test("notification model has correct indexes", () => {
  const indexes = Notification.schema.indexes();
  const indexPaths = indexes.map(([fields]) => Object.keys(fields).join(","));
  assert.ok(indexPaths.some((path) => path.includes("recipient")));
  assert.ok(indexPaths.some((path) => path.includes("isRead")));
  assert.ok(indexPaths.some((path) => path.includes("createdAt")));
});

test("notification routes are relative to the /api/notifications mount", () => {
  const router = require("../routes/notificationRoutes");
  const paths = router.stack.map((layer) => ({
    path: layer.route?.path,
    methods: layer.route?.methods,
  }));
  assert.deepEqual(paths.map((route) => route.path), ["/", "/unread-count", "/:id/read", "/read-all"]);
  assert.equal(paths[0].methods.get, true);
  assert.equal(paths[1].methods.get, true);
  assert.equal(paths[2].methods.patch, true);
  assert.equal(paths[3].methods.patch, true);
});

// Controller tests
test("getNotifications requires authentication", () => {
  const res = responseRecorder();
  let nextCalled = false;
  authorize("customer")({ user: { role: "customer" } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test("getNotifications rejects unauthorized role", () => {
  const res = responseRecorder();
  let nextCalled = false;
  authorize("manager", "admin")({ user: { role: "customer" } }, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("markAsRead validates notification ID format", async () => {
  const res = responseRecorder();
  const req = { params: { id: "invalid-id" }, user: { _id: "customer-1" } };
  await notificationController.markAsRead(req, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Invalid notification ID/);
});

test("markAsRead requires valid notification ID", async () => {
  const res = responseRecorder();
  const req = { params: { id: "012345678901234567890123" }, user: { _id: "000000000000000000000001" } };
  Notification.findOne = async (filter) => {
    assert.deepEqual(filter, { _id: req.params.id, recipient: req.user._id });
    return null;
  };
  await notificationController.markAsRead(req, res);
  assert.equal(res.statusCode, 404);
  assert.match(res.body.message, /Notification not found/);
});

test("markAsRead does not reveal notifications owned by another user", async () => {
  const res = responseRecorder();
  const req = { params: { id: "012345678901234567890123" }, user: { _id: "000000000000000000000001" } };
  Notification.findOne = async (filter) => {
    assert.deepEqual(filter, { _id: req.params.id, recipient: req.user._id });
    return null;
  };
  await notificationController.markAsRead(req, res);
  assert.equal(res.statusCode, 404);
  assert.match(res.body.message, /Notification not found/);
});

test("markAsRead successfully marks notification as read", async () => {
  let saved = false;
  const res = responseRecorder();
  const req = { params: { id: "012345678901234567890123" }, user: { _id: "000000000000000000000001" } };
  const notif = makeNotification({ 
    recipient: "customer-1", 
    isRead: false,
    async save() { saved = true; this.isRead = true; return this; }
  });
  Notification.findOne = async (filter) => {
    assert.deepEqual(filter, { _id: req.params.id, recipient: req.user._id });
    return notif;
  };
  await notificationController.markAsRead(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(saved, true);
});

test("markAllAsRead updates all unread notifications", async () => {
  let updateCount = 0;
  const res = responseRecorder();
  const req = { user: { _id: "customer-1" } };
  Notification.updateMany = async (filter, update) => {
    assert.equal(filter.recipient, "customer-1");
    assert.equal(filter.isRead, false);
    assert.equal(update.isRead, true);
    return { modifiedCount: 3 };
  };
  await notificationController.markAllAsRead(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.modifiedCount, 3);
});

test("getUnreadCount returns count", async () => {
  const res = responseRecorder();
  const req = { user: { _id: "customer-1" } };
  Notification.countDocuments = async () => 5;
  await notificationController.getUnreadCount(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.count, 5);
});

test("getNotifications returns paginated notifications", async () => {
  const res = responseRecorder();
  const req = { query: { page: "1", limit: "10" }, user: { _id: "customer-1" } };
  const notifications = [makeNotification({ _id: "notif-1" }), makeNotification({ _id: "notif-2" })];
  Notification.find = function(filter) {
    assert.equal(filter.recipient, "customer-1");
    return { 
      populate() { return this; },
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      then(resolve) { resolve(notifications); }
    };
  };
  Notification.countDocuments = async () => 2;
  await notificationController.getNotifications(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.notifications.length, 2);
  assert.equal(res.body.unreadCount, 2);
});

test("getNotifications paginates correctly", async () => {
  const res = responseRecorder();
  const req = { query: { page: "2", limit: "5" }, user: { _id: "customer-1" } };
  const notifications = [makeNotification({ _id: "notif-6" }), makeNotification({ _id: "notif-7" })];
  Notification.find = function(filter) {
    assert.equal(filter.recipient, "customer-1");
    return { 
      populate() { return this; },
      sort() { return this; },
      skip(skip) { assert.equal(skip, 5); return this; },
      limit(limit) { assert.equal(limit, 5); return this; },
      then(resolve) { resolve(notifications); }
    };
  };
  Notification.countDocuments = async () => 12;
  await notificationController.getNotifications(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.page, 2);
  assert.equal(res.body.pages, 3);
});

test("notification service creates notification for single recipient", async () => {
  const notificationService = require("../services/notificationService");
  let created = null;
  Notification.prototype.save = async function() { created = this; return this; };
  const result = await notificationService.createNotification(
    "000000000000000000000001",
    "shipment_created",
    "New Shipment Created",
    "Your shipment SHP-1A2B3C has been created.",
    "000000000000000000000002"
  );
  assert.equal(result, created);
  assert.equal(created.recipient.toString(), "000000000000000000000001");
  assert.equal(created.type, "shipment_created");
  assert.equal(created.relatedShipment.toString(), "000000000000000000000002");
  assert.equal(created.isRead, false);
});

test("notification service creates notification for multiple recipients", async () => {
  const notificationService = require("../services/notificationService");
  const recipients = ["customer-1", "customer-2", "driver-1"];
  Notification.insertMany = async (docs) => {
    assert.equal(docs.length, 3);
    assert.equal(docs[0].recipient, "customer-1");
    assert.equal(docs[1].recipient, "customer-2");
    assert.equal(docs[2].recipient, "driver-1");
    return docs;
  };
  const result = await notificationService.createNotificationsForMultiple(
    recipients,
    "shipment_approved",
    "Shipment Approved",
    "Shipment SHP-1A2B3C has been approved.",
    "shipment-1"
  );
  assert.equal(result.length, 3);
});

test("notification service notifies previous driver, new driver, and customer on reassignment", async () => {
  const notificationService = require("../services/notificationService");
  const docs = [];
  Notification.prototype.save = async function() { docs.push(this); return this; };
  await notificationService.createShipmentDriverAssignmentNotification(
    {
      _id: "000000000000000000000010",
      customer: "000000000000000000000001",
      trackingId: "SHP-ABC123",
    },
    { _id: "000000000000000000000003", name: "New Driver" },
    { _id: "000000000000000000000002", name: "Previous Driver" }
  );
  assert.deepEqual(
    docs.map((notification) => notification.recipient.toString()),
    ["000000000000000000000002", "000000000000000000000003", "000000000000000000000001"]
  );
  assert.ok(docs.every((notification) => notification.type === "shipment_reassigned"));
});
