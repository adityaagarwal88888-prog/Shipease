
const test = require("node:test");
const assert = require("node:assert/strict");

const Shipment = require("../models/Shipment");
const { getShipmentAnalytics } = require("../controllers/analyticsController");

const originalAggregate = Shipment.aggregate;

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
    }
  };
}

test.afterEach(() => {
  Shipment.aggregate = originalAggregate;
});

test("analytics returns shipment counts and completion rate", async () => {
  Shipment.aggregate = async () => [{
    total: 10,
    pending: 2,
    approved: 3,
    rejected: 1,
    assigned: 4,
    pickedUp: 1,
    inTransit: 2,
    outForDelivery: 1,
    delivered: 3
  }];

  const res = responseRecorder();

  await getShipmentAnalytics({}, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.analytics.total, 10);
  assert.equal(res.body.analytics.delivered, 3);
  assert.equal(res.body.analytics.deliveryCompletionRate, 33.33);
});

test("analytics returns zero values when there are no shipments", async () => {
  Shipment.aggregate = async () => [];

  const res = responseRecorder();

  await getShipmentAnalytics({}, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.analytics.total, 0);
  assert.equal(res.body.analytics.deliveryCompletionRate, 0);
});

test("analytics handles database errors", async () => {
  Shipment.aggregate = async () => {
    throw new Error("Database unavailable");
  };

  const res = responseRecorder();

  await getShipmentAnalytics({}, res);

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.success, false);
});
