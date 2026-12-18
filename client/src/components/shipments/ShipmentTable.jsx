const labelize = (value = "pending") => value.replaceAll("_", " ");
const dateLabel = (value) => value ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value)) : "—";

function ShipmentTable({ shipments, loading, error, onRetry, onView, selectedShipmentId }) {
  if (loading) return <div className="table-state" role="status"><span className="loading-mark" />Loading your shipments…</div>;
  if (error) return <div className="table-state table-error" role="alert">{error} <button type="button" onClick={onRetry}>Retry</button></div>;
  if (!shipments.length) return <div className="table-state"><strong>No shipments yet.</strong><span>Create a booking to see it here.</span></div>;

  return (
    <div className="shipment-table-wrap">
      <table className="shipment-table">
        <thead><tr><th>TRACKING ID</th><th>ROUTE</th><th>BOOKED</th><th>BOOKING</th><th>STATUS</th>{onView && <th>DETAILS</th>}</tr></thead>
        <tbody>{shipments.map((shipment) => (
          <tr key={shipment._id}>
            <td className="tracking-cell">{shipment.trackingId}</td>
            <td><span>{shipment.pickupAddress?.city || "—"}</span><span className="route-arrow"> → </span><span>{shipment.deliveryAddress?.city || "—"}</span></td>
            <td>{dateLabel(shipment.createdAt)}</td>
            <td><span className={`status-tag status-${shipment.bookingStatus}`}>{labelize(shipment.bookingStatus)}</span></td>
            <td><span className={`status-tag status-${shipment.currentStatus || shipment.shipmentStatus}`}>{labelize(shipment.currentStatus || shipment.shipmentStatus)}</span></td>
            {onView && <td><button type="button" className="table-action" onClick={() => onView(shipment)} aria-expanded={shipment._id === selectedShipmentId}>{shipment._id === selectedShipmentId ? "Close" : "Details / map"}</button></td>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default ShipmentTable;
