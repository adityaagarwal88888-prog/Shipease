
import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import StatCard from "../components/dashboard/StatCard";
import api from "../services/api";

const BOOKING_COLORS = {
  Pending: "#d4a72c",
  Approved: "#244be8",
  Rejected: "#c44b43"
};

function Analytics() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/analytics/shipments");
      setAnalytics(response.data.analytics);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load shipment analytics."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const bookingStats = analytics
    ? [
        { label: "Pending", value: analytics.pending ?? 0 },
        { label: "Approved", value: analytics.approved ?? 0 },
        { label: "Rejected", value: analytics.rejected ?? 0 }
      ]
    : [];

  const deliveryStats = analytics
    ? [
        { label: "Assigned", value: analytics.assigned ?? 0 },
        { label: "Picked up", value: analytics.pickedUp ?? 0 },
        { label: "In transit", value: analytics.inTransit ?? 0 },
        {
          label: "Out for delivery",
          value: analytics.outForDelivery ?? 0
        },
        { label: "Delivered", value: analytics.delivered ?? 0 }
      ]
    : [];

  const bookingTotal = bookingStats.reduce(
    (sum, item) => sum + item.value,
    0
  );

  const maxDelivery = Math.max(
    1,
    ...deliveryStats.map((item) => item.value)
  );

  const bookingGradient = bookingTotal
    ? (() => {
        let current = 0;

        const segments = bookingStats.map((item) => {
          const start = current;
          current += (item.value / bookingTotal) * 100;

          return `${BOOKING_COLORS[item.label]} ${start}% ${current}%`;
        });

        return `conic-gradient(${segments.join(", ")})`;
      })()
    : "#eef0f4";

  const completionRate = Math.min(
    100,
    Math.max(0, analytics?.deliveryCompletionRate ?? 0)
  );

  return (
    <DashboardLayout>
      <DashboardHeader
        title="Shipment analytics"
        description="Monitor shipment volume, booking decisions, and delivery performance."
      />

      <div className="dashboard-content analytics-page">
        <div className="analytics-toolbar">
          <div>
            <span className="section-kicker">
              OPERATIONS INTELLIGENCE
            </span>
            <p>Live statistics from your shipment database.</p>
          </div>

          <button
            className="dashboard-button secondary"
            type="button"
            onClick={fetchAnalytics}
            disabled={loading}
          >
            {loading ? "LOADING..." : "↻ REFRESH"}
          </button>
        </div>

        {error && (
          <div className="dashboard-error" role="alert">
            {error}
            <button type="button" onClick={fetchAnalytics}>
              Retry
            </button>
          </div>
        )}

        {loading && !analytics ? (
          <div className="table-state">
            <span className="loading-mark" />
            Loading shipment analytics...
          </div>
        ) : analytics && (
          <>
            {/* SUMMARY CARDS */}

            <section className="stats-grid analytics-summary">
              <StatCard
                label="TOTAL SHIPMENTS"
                value={analytics.total ?? 0}
                description="All recorded bookings"
                icon="01"
              />

              <StatCard
                label="PENDING APPROVAL"
                value={analytics.pending ?? 0}
                description="Awaiting manager review"
                icon="02"
                accent
              />

              <StatCard
                label="IN TRANSIT"
                value={analytics.inTransit ?? 0}
                description="Currently moving"
                icon="03"
              />

              <StatCard
                label="DELIVERED"
                value={analytics.delivered ?? 0}
                description="Successfully completed"
                icon="04"
                accent
              />
            </section>

            {/* BOOKING DONUT + COMPLETION RATE */}

            <section className="analytics-grid">
              <article className="dashboard-section analytics-panel">
                <div className="section-heading">
                  <div>
                    <span className="section-kicker">
                      BOOKING OVERVIEW
                    </span>
                    <h2>Booking distribution</h2>
                    <p>Breakdown of shipment booking decisions.</p>
                  </div>
                </div>

                <div className="booking-chart-content">
                  <div
                    className="booking-donut"
                    style={{ background: bookingGradient }}
                    role="img"
                    aria-label="Booking distribution donut chart"
                  >
                    <div className="booking-donut-center">
                      <strong>{analytics.total ?? 0}</strong>
                      <span>TOTAL</span>
                    </div>
                  </div>

                  <div className="booking-legend">
                    {bookingStats.map((item) => {
                      const percentage = bookingTotal
                        ? ((item.value / bookingTotal) * 100).toFixed(1)
                        : "0.0";

                      return (
                        <div
                          className="booking-legend-item"
                          key={item.label}
                        >
                          <div className="booking-legend-label">
                            <span
                              className={`booking-dot ${item.label.toLowerCase()}`}
                            />
                            <span>{item.label}</span>
                          </div>

                          <strong>{item.value}</strong>

                          <span className="booking-percentage">
                            {percentage}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>

              <article className="dashboard-section analytics-panel">
                <div className="section-heading">
                  <div>
                    <span className="section-kicker">
                      DELIVERY PERFORMANCE
                    </span>
                    <h2>Completion rate</h2>
                  </div>
                </div>

                <div className="completion-content">
                  <div className="completion-value">
                    {completionRate}%
                  </div>

                  <p>
                    Delivered shipments as a percentage of
                    non-rejected bookings.
                  </p>

                  <div className="completion-track">
                    <div
                      className="completion-fill"
                      style={{ width: `${completionRate}%` }}
                    />
                  </div>
                </div>
              </article>
            </section>

            {/* SHIPMENT LIFECYCLE CHART */}

            <section className="dashboard-section analytics-panel">
              <div className="section-heading">
                <div>
                  <span className="section-kicker">
                    SHIPMENT LIFECYCLE
                  </span>
                  <h2>Delivery status breakdown</h2>
                  <p>
                    Number of shipments at each delivery stage.
                  </p>
                </div>

                <span className="section-number">
                  {analytics.total ?? 0} TOTAL
                </span>
              </div>

              <div className="delivery-chart">
                {deliveryStats.map((item) => {
                  const percentage = (item.value / maxDelivery) * 100;

                  return (
                    <div
                      className="delivery-chart-row"
                      key={item.label}
                    >
                      <div className="delivery-chart-info">
                        <span className="delivery-chart-label">
                          {item.label}
                        </span>

                        <strong>{item.value}</strong>
                      </div>

                      <div
                        className="delivery-chart-track"
                        role="progressbar"
                        aria-label={`${item.label} shipments`}
                        aria-valuenow={item.value}
                        aria-valuemin={0}
                        aria-valuemax={maxDelivery}
                      >
                        <div
                          className="delivery-chart-fill"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {!loading && !error && analytics?.total === 0 && (
          <p className="table-state">
            No shipments have been recorded yet. Bookings will appear here
            once customers create shipments.
          </p>
        )}
      </div>
    </DashboardLayout>
  );
}

export default Analytics;
