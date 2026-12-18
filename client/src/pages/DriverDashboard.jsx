import { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import ShipmentDetails from "../components/shipments/ShipmentDetails";
import api from "../services/api";

const nextStatus = { pending: "picked_up", assigned: "picked_up", picked_up: "in_transit", in_transit: "out_for_delivery", out_for_delivery: "delivered" };
const label = (status = "pending") => status.replaceAll("_", " ");
const requestError = (error) => error.response?.data?.message || error.message || "Request failed. Please try again.";

function DriverDashboard() {
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [expandedId, setExpandedId] = useState("");

  const loadShipments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/shipments/assigned");
      setShipments(response.data.shipments || []);
    } catch (loadError) { setError(requestError(loadError)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadShipments(); }, [loadShipments]);

  const updateStatus = async (shipment) => {
    const status = nextStatus[shipment.shipmentStatus];
    if (!status) return;
    setBusyId(shipment._id);
    setActionError("");
    setNotice("");
    try {
      const response = await api.patch(`/shipments/${shipment._id}/status`, { status });
      setNotice(response.data.message || `Shipment status updated to ${label(status)}.`);
      await loadShipments();
    } catch (updateError) { setActionError(requestError(updateError)); }
    finally { setBusyId(""); }
  };

  return <DashboardLayout>
    <DashboardHeader title="Assigned shipments" description="Review pickup and delivery details, then record each handoff as it happens." />
    <div className="dashboard-content">
      <section className="dashboard-section operations-section">
        <div className="section-heading"><div><span className="section-kicker">DRIVER WORKSPACE</span><h2>Your route queue</h2></div><span className="section-number">{loading ? "—" : `${shipments.length} ASSIGNED`}</span></div>
        {notice && <p className="success-message" role="status">{notice}</p>}{actionError && <p className="inline-error" role="alert">{actionError}</p>}
        {loading ? <p className="table-state" role="status">Loading assigned shipments…</p> : error ? <p className="inline-error" role="alert">{error}<button type="button" onClick={loadShipments}>Retry</button></p> : shipments.length === 0 ? <p className="table-state"><strong>No shipments assigned.</strong><span>New assignments will appear here.</span></p> : <div className="operations-list">{shipments.map((shipment) => {
          const currentStatus = shipment.currentStatus || shipment.shipmentStatus;
          const next = nextStatus[currentStatus];
          return <article className="operation-item" key={shipment._id}>
            <div className="operation-summary"><div><span className="tracking-cell">{shipment.trackingId}</span><h3>{shipment.pickupAddress.city} <span>→</span> {shipment.deliveryAddress.city}</h3><p>{shipment.packageDetails.description} · {shipment.packageDetails.weight} kg · {shipment.packageDetails.quantity} unit(s)</p></div><div className="operation-state"><span className={`status-tag status-${shipment.bookingStatus}`}>{shipment.bookingStatus}</span><span className={`status-tag status-${currentStatus}`}>{label(currentStatus)}</span></div></div>
            <div className="operation-controls"><button type="button" className="dashboard-button" disabled={!next || busyId === shipment._id || shipment.bookingStatus !== "approved"} onClick={() => updateStatus(shipment)}>{busyId === shipment._id ? "SAVING…" : next ? `MARK ${label(next).toUpperCase()}` : "DELIVERED"}</button><button type="button" className="table-action" aria-expanded={expandedId === shipment._id} onClick={() => setExpandedId((current) => current === shipment._id ? "" : shipment._id)}>{expandedId === shipment._id ? "Hide details" : "Pickup, delivery, history & map"}</button></div>
            {expandedId === shipment._id && <ShipmentDetails key={shipment._id} shipment={shipment} />}
          </article>;
        })}</div>}
      </section>
    </div>
  </DashboardLayout>;
}

export default DriverDashboard;
