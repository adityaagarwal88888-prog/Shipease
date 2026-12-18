import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import DashboardLayout from "../layouts/DashboardLayout";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import StatCard from "../components/dashboard/StatCard";
import ShipmentForm from "../components/shipments/ShipmentForm";
import ShipmentTable from "../components/shipments/ShipmentTable";
import ShipmentDetails from "../components/shipments/ShipmentDetails";
import api from "../services/api";

const apiError = (error, fallback) => error.response?.data?.message || error.message || fallback;

function CustomerDashboard() {
  const location = useLocation();
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [trackingQuery, setTrackingQuery] = useState("");
  const [selectedShipment, setSelectedShipment] = useState(null);

  const fetchShipments = useCallback(async () => {
    setLoading(true);
    setListError("");
    try {
      const response = await api.get("/shipments/mine");
      setShipments(response.data.shipments || []);
    } catch (error) {
      setListError(apiError(error, "Unable to load your shipments. Please try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchShipments(); }, [fetchShipments]);

  const createShipment = async (payload) => {
    setSubmitting(true);
    setFormError("");
    setSuccessMessage("");
    try {
      const response = await api.post("/shipments", payload);
      setShipments((current) => [response.data.shipment, ...current]);
      setSuccessMessage(response.data.message || "Shipment booking created successfully.");
      return true;
    } catch (error) {
      setFormError(apiError(error, "Unable to create shipment. Please check your details and try again."));
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const activeShipments = useMemo(() => shipments.filter((shipment) => !["delivered", "cancelled", "rejected"].includes(shipment.shipmentStatus) && shipment.bookingStatus !== "rejected"), [shipments]);
  const deliveredCount = shipments.filter((shipment) => shipment.shipmentStatus === "delivered").length;
  const pendingCount = shipments.filter((shipment) => shipment.bookingStatus === "pending").length;
  const isShipmentsPage = location.pathname === "/customer/shipments";
  const isTrackPage = location.pathname === "/customer/track";
  const title = isTrackPage ? "Track a shipment" : isShipmentsPage ? "My shipments" : "Overview";
  const description = isTrackPage ? "Look up the latest status of a shipment in your account." : isShipmentsPage ? "Review every shipment booking associated with your account." : "Create bookings and follow every delivery from one place.";
  const trackedShipment = isTrackPage && trackingQuery.trim() ? shipments.find((item) => item.trackingId?.toLowerCase() === trackingQuery.trim().toLowerCase()) : null;

  return (
    <DashboardLayout>
      <DashboardHeader title={title} description={description} action={!isTrackPage && !isShipmentsPage && <a className="dashboard-button header-book" href="#new-shipment">NEW SHIPMENT <span aria-hidden="true">+</span></a>} />
      <div className="dashboard-content">
        {!isShipmentsPage && !isTrackPage && <section className="stats-grid" aria-label="Shipment statistics">
          <StatCard label="TOTAL SHIPMENTS" value={loading ? "—" : shipments.length} description="All bookings in your account" icon="01" />
          <StatCard label="IN PROGRESS" value={loading ? "—" : activeShipments.length} description="Bookings still moving through the network" icon="02" accent />
          <StatCard label="DELIVERED" value={loading ? "—" : deliveredCount} description="Successfully delivered shipments" icon="03" />
          <StatCard label="AWAITING REVIEW" value={loading ? "—" : pendingCount} description="Bookings pending manager approval" icon="04" />
        </section>}

        {isTrackPage ? <section className="dashboard-section track-section">
          <div className="section-heading"><div><span className="section-kicker">TRACKING LOOKUP</span><h2>Find a shipment</h2></div></div>
          <label className="track-input"><span>TRACKING ID</span><input value={trackingQuery} onChange={(event) => setTrackingQuery(event.target.value)} placeholder="e.g. SHP-1A2B3C4D" /></label>
          {trackingQuery.trim() && !loading && !listError && (trackedShipment ? <><div className="track-result"><div><span className="section-kicker">{trackedShipment.trackingId}</span><h3>{trackedShipment.pickupAddress?.city} <span>→</span> {trackedShipment.deliveryAddress?.city}</h3></div><div className="track-status"><span className={`status-tag status-${trackedShipment.currentStatus || trackedShipment.shipmentStatus}`}>{(trackedShipment.currentStatus || trackedShipment.shipmentStatus)?.replaceAll("_", " ")}</span><span>Booking: {trackedShipment.bookingStatus}</span></div></div><ShipmentDetails key={trackedShipment._id} shipment={trackedShipment} /></> : <p className="track-not-found">No shipment with that tracking ID was found in your account.</p>)}
          {loading && <p className="track-not-found">Loading your shipments…</p>}{listError && <p className="inline-error" role="alert">{listError} <button type="button" onClick={fetchShipments}>Retry</button></p>}
        </section> : <>
          {!isShipmentsPage && <section className="dashboard-section" id="new-shipment">
            <div className="section-heading"><div><span className="section-kicker">BOOK A DELIVERY</span><h2>New shipment</h2><p>Enter pickup, delivery, and package details to create a booking.</p></div><span className="section-number">01 / BOOKING</span></div>
            {successMessage && <p className="success-message" role="status">{successMessage}</p>}
            {formError && <p className="inline-error" role="alert">{formError}</p>}
            <ShipmentForm onSubmit={createShipment} submitting={submitting} />
          </section>}
          <section className="dashboard-section">
            <div className="section-heading"><div><span className="section-kicker">SHIPMENT REGISTER</span><h2>{isShipmentsPage ? "All shipments" : "Recent shipments"}</h2></div><span className="section-number">{loading ? "—" : String(shipments.length).padStart(2, "0")} RECORDS</span></div>
            <ShipmentTable shipments={shipments} loading={loading} error={listError} onRetry={fetchShipments} onView={(shipment) => setSelectedShipment((current) => current?._id === shipment._id ? null : shipment)} selectedShipmentId={selectedShipment?._id} />
            {selectedShipment && <ShipmentDetails key={selectedShipment._id} shipment={selectedShipment} />}
          </section>
        </>}
      </div>
    </DashboardLayout>
  );
}

export default CustomerDashboard;
