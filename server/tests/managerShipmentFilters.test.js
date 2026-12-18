
const test = require("node:test");
const assert = require("node:assert/strict");

const Shipment = require("../models/Shipment");
const User = require("../models/User");
const { getManagerShipments } = require("../controllers/shipmentController");

const originalMethods = {
  countDocuments: Shipment.countDocuments,
  find: Shipment.find,
  userFind: User.find,
};

test.afterEach(() => {
  Shipment.countDocuments = originalMethods.countDocuments;
  Shipment.find = originalMethods.find;
  User.find = originalMethods.userFind;
});

function responseRecorder() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function setupMocks({ customers = [], shipments = [], total = shipments.length } = {}) {
  let capturedFilter;
  let capturedSkip;
  let capturedLimit;

  User.find = (query) => {
    assert.equal(query.role, "customer");
    return {
      distinct: async (field) => {
        assert.equal(field, "_id");
        return customers;
      },
    };
  };

  Shipment.countDocuments = async (filter) => {
    capturedFilter = filter;
    return total;
  };

  Shipment.find = (filter) => {
    capturedFilter = filter;

    const query = {
      populate() {
        return this;
      },
      sort(value) {
        assert.deepEqual(value, { createdAt: -1 });
        return this;
      },
      skip(value) {
        capturedSkip = value;
        return this;
      },
      limit(value) {
        capturedLimit = value;
        return Promise.resolve(shipments);
      },
    };

    return query;
  };

  return {
    get filter() {
      return capturedFilter;
    },
    get skip() {
      return capturedSkip;
    },
    get limit() {
      return capturedLimit;
    },
  };
}

test("manager listing returns paginated shipments", async () => {
  const mocks = setupMocks({
    shipments: [{ trackingId: "SHP001" }],
    total: 25,
  });

  const res = responseRecorder();

  await getManagerShipments(
    { query: { page: "2", limit: "10" } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.total, 25);
  assert.equal(res.body.page, 2);
  assert.equal(res.body.pages, 3);
  assert.equal(res.body.count, 1);
  assert.equal(mocks.skip, 10);
  assert.equal(mocks.limit, 10);
});

test("manager listing filters by booking and shipment status", async () => {
  const mocks = setupMocks();
  const res = responseRecorder();

  await getManagerShipments(
    {
      query: {
        bookingStatus: "approved",
        shipmentStatus: "in_transit",
      },
    },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(mocks.filter.bookingStatus, "approved");
  assert.equal(mocks.filter.shipmentStatus, "in_transit");
});

test("manager listing filters by driver ID", async () => {
  const driverId = "507f1f77bcf86cd799439011";
  const mocks = setupMocks();
  const res = responseRecorder();

  await getManagerShipments(
    { query: { driverId } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(mocks.filter.assignedDriver, driverId);
});

test("manager listing searches tracking ID and customer name", async () => {
  const customerId = "507f1f77bcf86cd799439012";
  const mocks = setupMocks({ customers: [customerId] });
  const res = responseRecorder();

  await getManagerShipments(
    { query: { search: "  SHP001  " } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(mocks.filter.$or.length, 2);
  assert.equal(
    mocks.filter.$or[0].trackingId.$regex,
    "SHP001"
  );
  assert.deepEqual(
    mocks.filter.$or[1].customer.$in,
    [customerId]
  );
});

test("manager listing rejects invalid booking status", async () => {
  const res = responseRecorder();

  await getManagerShipments(
    { query: { bookingStatus: "unknown" } },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Invalid booking status/);
});

test("manager listing rejects invalid shipment status", async () => {
  const res = responseRecorder();

  await getManagerShipments(
    { query: { shipmentStatus: "unknown" } },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Invalid shipment status/);
});

test("manager listing rejects invalid driver ID", async () => {
  const res = responseRecorder();

  await getManagerShipments(
    { query: { driverId: "invalid-id" } },
    res
  );

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /Invalid driver ID/);
});

test("manager listing caps page size at 50", async () => {
  const mocks = setupMocks();
  const res = responseRecorder();

  await getManagerShipments(
    { query: { limit: "100" } },
    res
  );

  assert.equal(res.statusCode, 200);
  assert.equal(mocks.limit, 50);
});
