
import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import ShipmentDetails from "../components/shipments/ShipmentDetails";
import api from "../services/api";

const errorMessage = (error) =>
  error.response?.data?.message || error.message || "Request failed. Please try again.";

function ManagerDashboard() {
  const [shipments, setShipments] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [driversLoading, setDriversLoading] = useState(true);
  const [error, setError] = useState("");
  const [driverError, setDriverError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState("");
  const [assignments, setAssignments] = useState({});
  const [selectedShipment, setSelectedShipment] = useState(null);

  const [view, setView] = useState("pending");
  const [search, setSearch] = useState("");
  const [bookingStatus, setBookingStatus] = useState("");
  const [shipmentStatus, setShipmentStatus] = useState("");
  const [driverId, setDriverId] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadShipments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = { page, limit: 10 };

      if (view === "pending") {
        params.bookingStatus = "pending";
      } else {
        if (search.trim()) params.search = search.trim();
        if (bookingStatus) params.bookingStatus = bookingStatus;
        if (shipmentStatus) params.shipmentStatus = shipmentStatus;
        if (driverId) params.driverId = driverId;
      }

      const { data } = await api.get("/shipments", { params });
      setShipments(data.shipments || []);
      setPages(data.pages || 1);
      setTotal(data.total || 0);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, view, search, bookingStatus, shipmentStatus, driverId]);

  const loadDrivers = useCallback(async () => {
    setDriversLoading(true);
    setDriverError("");

    try {
      const { data } = await api.get("/shipments/drivers");
      setDrivers(data.drivers || []);
    } catch (err) {
      setDriverError(errorMessage(err));
    } finally {
      setDriversLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShipments();
    loadDrivers();
  }, [loadShipments, loadDrivers]);

  const runAction = async (request, message) => {
    setActionError("");
    setNotice("");

    try {
      const { data } = await request();
      setNotice(data.message || message);
      setRejecting(null);
      setReason("");
      await loadShipments();
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  const approve = (id) =>
    runAction(() => api.patch(`/shipments/${id}/approve`), "Booking approved.");

  const reject = (id) => {
    if (!reason.trim()) {
      setActionError("Enter a reason before rejecting this booking.");
      return;
    }
    runAction(
      () => api.patch(`/shipments/${id}/reject`, { reason: reason.trim() }),
      "Booking rejected."
    );
  };

  const assign = (id) => {
    const selectedDriver = assignments[id];
    if (!selectedDriver) {
      setActionError("Select a driver to assign.");
      return;
    }
    runAction(
      () => api.patch(`/shipments/${id}/assign`, { driverId: selectedDriver }),
      "Driver assigned."
    );
  };

  const clearFilters = () => {
    setSearch("");
    setBookingStatus("");
    setShipmentStatus("");
    setDriverId("");
    setPage(1);
  };

  const visibleShipments = view === "pending"
    ? shipments.filter((s) => s.bookingStatus === "pending")
    : shipments;

  return (
    <DashboardLayout>
      <DashboardHeader title="Shipment operations" description="Review bookings, assign drivers, and follow shipment progress." />

      <div className="dashboard-content">
        <section className="dashboard-section operations-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">MANAGEMENT WORKSPACE</span>
              <h2>{view === "pending" ? "Pending bookings" : "All shipments"}</h2>
            </div>
            <div className="operations-actions">
              <button className={`dashboard-button secondary ${view === "pending" ? "selected" : ""}`} onClick={() => { setPage(1); setView("pending"); }}>PENDING</button>
              <button className={`dashboard-button secondary ${view === "all" ? "selected" : ""}`} onClick={() => { setPage(1); setView("all"); }}>ALL SHIPMENTS</button>
            </div>
          </div>

          {view === "all" && (
            <div className="shipment-filters">
              <input
                placeholder="Search tracking ID or customer name..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                aria-label="Search shipments"
              />
              <select value={bookingStatus} onChange={(e) => { setBookingStatus(e.target.value); setPage(1); }}>
                <option value="">All booking statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
              <select value={shipmentStatus} onChange={(e) => { setShipmentStatus(e.target.value); setPage(1); }}>
                <option value="">All shipment statuses</option>
                <option value="pending">Pending</option>
                <option value="picked_up">Picked Up</option>
                <option value="in_transit">In Transit</option>
                <option value="out_for_delivery">Out for Delivery</option>
                <option value="delivered">Delivered</option>
                <option value="cancelled">Cancelled</option>
                <option value="exception">Exception</option>
              </select>
              <select value={driverId} onChange={(e) => { setDriverId(e.target.value); setPage(1); }}>
                <option value="">All drivers</option>
                {drivers.map((driver) => (
                  <option value={driver._id} key={driver._id}>{driver.name}</option>
                ))}
              </select>
              <button className="dashboard-button secondary" onClick={clearFilters}>CLEAR FILTERS</button>
            </div>
          )}

          {notice && <p className="success-message" role="status">{notice}</p>}
          {(error || actionError) && (
            <p className="inline-error" role="alert">
              {actionError || error}
              <button onClick={loadShipments}>Retry list</button>
            </p>
          )}

          {loading ? (
            <p className="table-state">Loading shipments…</p>
          ) : visibleShipments.length === 0 ? (
            <p className="table-state"><strong>{view === "pending" ? "No pending bookings." : "No shipments found."}</strong></p>
          ) : (
            <div className="operations-list">
              {visibleShipments.map((shipment) => (
                <article className="operation-item" key={shipment._id}>
                  <div className="operation-summary">
                    <div>
                      <span className="tracking-cell">{shipment.trackingId}</span>
                      <h3>{shipment.pickupAddress.city} <span>→</span> {shipment.deliveryAddress.city}</h3>
                      <p>{shipment.customer?.name || "Customer"} · {new Date(shipment.createdAt).toLocaleDateString("en-IN")}</p>
                    </div>
                    <div className="operation-state">
                      <span className={`status-tag status-${shipment.bookingStatus}`}>{shipment.bookingStatus}</span>
                      <span className={`status-tag status-${shipment.currentStatus || shipment.shipmentStatus}`}>
                        {(shipment.currentStatus || shipment.shipmentStatus)?.replaceAll("_", " ")}
                      </span>
                    </div>
                  </div>

                  <div className="operation-controls">
                    {shipment.bookingStatus === "pending" && (
                      <>
                        <button className="dashboard-button" onClick={() => approve(shipment._id)}>APPROVE</button>
                        {rejecting === shipment._id ? (
                          <div className="reject-control">
                            <input placeholder="Reason for rejection" value={reason} onChange={(e) => setReason(e.target.value)} maxLength="500" />
                            <button className="dashboard-button danger" onClick={() => reject(shipment._id)}>CONFIRM REJECTION</button>
                            <button className="text-button" onClick={() => { setRejecting(null); setReason(""); }}>Cancel</button>
                          </div>
                        ) : (
                          <button className="dashboard-button secondary danger-text" onClick={() => { setRejecting(shipment._id); setReason(""); setActionError(""); }}>REJECT</button>
                        )}
                      </>
                    )}

                    {shipment.bookingStatus === "approved" && !shipment.assignedDriver && (
                      <div className="assign-control">
                        {driversLoading ? <span>Loading drivers…</span> : (
                          <select value={assignments[shipment._id] || ""} onChange={(e) => setAssignments((current) => ({ ...current, [shipment._id]: e.target.value }))}>
                            <option value="">{drivers.length ? "Select driver" : "No active drivers"}</option>
                            {drivers.map((driver) => (
                              <option value={driver._id} key={driver._id}>{driver.name} · {driver.phone || driver.email}</option>
                            ))}
                          </select>
                        )}
                        <button className="dashboard-button" disabled={driversLoading || !drivers.length} onClick={() => assign(shipment._id)}>ASSIGN</button>
                        {driverError && <span className="inline-error">{driverError} <button onClick={loadDrivers}>Retry</button></span>}
                      </div>
                    )}

                    {shipment.assignedDriver && <span className="assigned-driver">Assigned to {shipment.assignedDriver.name || "driver"}</span>}

                    <button className="table-action" onClick={() => setSelectedShipment((current) => current?._id === shipment._id ? null : shipment)}>
                      {selectedShipment?._id === shipment._id ? "Hide details" : "View details / route"}
                    </button>
                  </div>

                  {selectedShipment?._id === shipment._id && <ShipmentDetails key={shipment._id} shipment={shipment} />}
                </article>
              ))}
            </div>
          )}

          {!loading && view === "all" && total > 0 && (
            <div className="shipment-pagination">
              <span>Page {page} of {pages} · {total} shipments</span>
              <button className="dashboard-button secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>PREVIOUS</button>
              <button className="dashboard-button secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>NEXT</button>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

export default ManagerDashboard;
