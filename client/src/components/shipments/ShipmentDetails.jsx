import { Suspense, lazy, useEffect, useState } from "react";
import api from "../../services/api";

const ShipmentMap = lazy(() => import("./ShipmentMap"));

const statusLabel = (status = "pending") => status.replaceAll("_", " ");
const formatDate = (value) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Time unavailable";

function effectiveLegacyStatus(shipment) {
  if (shipment.currentStatus) return shipment.currentStatus;
  if (shipment.bookingStatus === "rejected") return "rejected";
  if (shipment.assignedDriver) return "assigned";
  if (shipment.bookingStatus === "approved") return "approved";
  return shipment.shipmentStatus || "pending";
}

function ShipmentDetails({ shipment: initialShipment }) {
  const [shipment, setShipment] = useState(initialShipment);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get(`/shipments/${initialShipment._id}`).then((response) => {
      if (active) setShipment(response.data.shipment);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || "Could not load full shipment details.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialShipment._id]);

  const events = shipment.statusHistory?.length ? [...shipment.statusHistory].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)) : [{ status: effectiveLegacyStatus(shipment), timestamp: shipment.updatedAt || shipment.createdAt, note: "Historical status events were not recorded for this shipment." }];

  return <section className="shipment-details" aria-label={`Details for ${shipment.trackingId}`}>
    {error && <p className="dashboard-error" role="alert">{error}</p>}
    {(loading && !error) && <p className="dashboard-notice" role="status">Loading detailed address and route…</p>}
    <div className="shipment-details-grid">
      <div className="shipment-address"><span className="section-kicker">PICKUP</span><strong>{shipment.pickupAddress.name}</strong><span>{shipment.pickupAddress.street}{shipment.pickupAddress.locality ? `, ${shipment.pickupAddress.locality}` : ""}</span><span>{shipment.pickupAddress.city}, {shipment.pickupAddress.state} {shipment.pickupAddress.postalCode}</span><span>{shipment.pickupAddress.phone}</span></div>
      <div className="shipment-address"><span className="section-kicker">DELIVERY</span><strong>{shipment.deliveryAddress.name}</strong><span>{shipment.deliveryAddress.street}{shipment.deliveryAddress.locality ? `, ${shipment.deliveryAddress.locality}` : ""}</span><span>{shipment.deliveryAddress.city}, {shipment.deliveryAddress.state} {shipment.deliveryAddress.postalCode}</span><span>{shipment.deliveryAddress.phone}</span></div>
    </div>
    {shipment.rejectionReason && <p className="shipment-rejection"><strong>Rejection reason:</strong> {shipment.rejectionReason}</p>}
    <div className="shipment-progress"><h3>STATUS HISTORY</h3><ol className="shipment-timeline">{events.map((event, index) => <li key={`${event.status}-${event.timestamp}-${index}`} className="timeline-event"><span className="timeline-marker" /><div><strong>{statusLabel(event.status)}</strong><time dateTime={event.timestamp}>{formatDate(event.timestamp)}</time>{event.note && <p>{event.note}</p>}</div></li>)}</ol></div>
    {!loading && <Suspense fallback={<p className="dashboard-notice" role="status">Loading interactive map…</p>}><ShipmentMap shipment={shipment} /></Suspense>}
  </section>;
}

export default ShipmentDetails;
