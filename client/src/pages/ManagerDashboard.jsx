import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import ShipmentDetails from "../components/shipments/ShipmentDetails";
import api from "../services/api";

const errorMessage = (error) => error.response?.data?.message || error.message || "Request failed. Please try again.";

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

  const loadShipments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/shipments");
      setShipments(response.data.shipments || []);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally { setLoading(false); }
  }, []);

  const loadDrivers = useCallback(async () => {
    setDriversLoading(true);
    setDriverError("");
    try {
      const response = await api.get("/shipments/drivers");
      setDrivers(response.data.drivers || []);
    } catch (requestError) {
      setDriverError(errorMessage(requestError));
    } finally { setDriversLoading(false); }
  }, []);

  useEffect(() => { loadShipments(); loadDrivers(); }, [loadShipments, loadDrivers]);

  const runAction = async (request, message) => {
    setActionError("");
    setNotice("");
    try {
      const response = await request();
      setNotice(response.data.message || message);
      setRejecting(null);
      setReason("");
      await loadShipments();
    } catch (requestError) { setActionError(errorMessage(requestError)); }
  };

  const approve = (id) => runAction(() => api.patch(`/shipments/${id}/approve`), "Booking approved.");
  const reject = (id) => {
    if (!reason.trim()) { setActionError("Enter a reason before rejecting this booking."); return; }
    runAction(() => api.patch(`/shipments/${id}/reject`, { reason: reason.trim() }), "Booking rejected.");
  };
  const assign = (id) => {
    const driverId = assignments[id];
    if (!driverId) { setActionError("Select a driver to assign."); return; }
    runAction(() => api.patch(`/shipments/${id}/assign`, { driverId }), "Driver assigned.");
  };

  const visibleShipments = view === "pending" ? shipments.filter((shipment) => shipment.bookingStatus === "pending") : shipments;

  return <DashboardLayout>
    <DashboardHeader title="Shipment operations" description="Review bookings, assign drivers, and follow shipment progress." />
    <div className="dashboard-content">
      <section className="dashboard-section operations-section">
        <div className="section-heading"><div><span className="section-kicker">MANAGEMENT WORKSPACE</span><h2>{view === "pending" ? "Pending bookings" : "All shipments"}</h2></div><div className="operations-actions"><button type="button" className={`dashboard-button secondary ${view === "pending" ? "selected" : ""}`} onClick={() => setView("pending")}>PENDING</button><button type="button" className={`dashboard-button secondary ${view === "all" ? "selected" : ""}`} onClick={() => setView("all")}>ALL SHIPMENTS</button></div></div>
        {notice && <p className="success-message" role="status">{notice}</p>}{(error || actionError) && <p className="inline-error" role="alert">{actionError || error}<button type="button" onClick={loadShipments}>Retry list</button></p>}
        {loading ? <p className="table-state" role="status">Loading shipments…</p> : visibleShipments.length === 0 ? <p className="table-state"><strong>{view === "pending" ? "No pending bookings." : "No shipments found."}</strong></p> : <div className="operations-list">{visibleShipments.map((shipment) => <article className="operation-item" key={shipment._id}>
          <div className="operation-summary"><div><span className="tracking-cell">{shipment.trackingId}</span><h3>{shipment.pickupAddress.city} <span>→</span> {shipment.deliveryAddress.city}</h3><p>{shipment.customer?.name || "Customer"} · {new Date(shipment.createdAt).toLocaleDateString("en-IN")}</p></div><div className="operation-state"><span className={`status-tag status-${shipment.bookingStatus}`}>{shipment.bookingStatus}</span><span className={`status-tag status-${shipment.currentStatus || shipment.shipmentStatus}`}>{(shipment.currentStatus || shipment.shipmentStatus)?.replaceAll("_", " ")}</span></div></div>
          <div className="operation-controls">
            {shipment.bookingStatus === "pending" && <><button type="button" className="dashboard-button" onClick={() => approve(shipment._id)}>APPROVE</button>{rejecting === shipment._id ? <div className="reject-control"><input aria-label="Rejection reason" placeholder="Reason for rejection" value={reason} onChange={(event) => setReason(event.target.value)} maxLength="500" /><button type="button" className="dashboard-button danger" onClick={() => reject(shipment._id)}>CONFIRM REJECTION</button><button type="button" className="text-button" onClick={() => { setRejecting(null); setReason(""); }}>Cancel</button></div> : <button type="button" className="dashboard-button secondary danger-text" onClick={() => { setRejecting(shipment._id); setReason(""); setActionError(""); }}>REJECT</button>}</>}
            {shipment.bookingStatus === "approved" && !shipment.assignedDriver && <div className="assign-control">{driversLoading ? <span>Loading drivers…</span> : <select aria-label={`Assign driver for ${shipment.trackingId}`} value={assignments[shipment._id] || ""} onChange={(event) => setAssignments((current) => ({ ...current, [shipment._id]: event.target.value }))}><option value="">{drivers.length ? "Select driver" : "No active drivers"}</option>{drivers.map((driver) => <option value={driver._id} key={driver._id}>{driver.name} · {driver.phone || driver.email}</option>)}</select>}<button type="button" className="dashboard-button" disabled={driversLoading || !drivers.length} onClick={() => assign(shipment._id)}>ASSIGN</button>{driverError && <span className="inline-error">{driverError} <button type="button" onClick={loadDrivers}>Retry</button></span>}</div>}
            {shipment.assignedDriver && <span className="assigned-driver">Assigned to {shipment.assignedDriver.name || "driver"}</span>}
            <button type="button" className="table-action" onClick={() => setSelectedShipment((current) => current?._id === shipment._id ? null : shipment)}>{selectedShipment?._id === shipment._id ? "Hide details" : "View details / route"}</button>
          </div>
          {selectedShipment?._id === shipment._id && <ShipmentDetails key={shipment._id} shipment={shipment} />}
        </article>)}</div>}
      </section>
    </div>
  </DashboardLayout>;
}

export default ManagerDashboard;
