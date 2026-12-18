import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import api from "../../services/api";

const icon = L.divIcon({ className: "shipment-map-pin", html: "<span></span>", iconSize: [20, 20], iconAnchor: [10, 10] });
const pointFor = (address) => {
  const { latitude, longitude } = address?.coordinates || {};
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
    ? [latitude, longitude]
    : null;
};

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 13);
    else map.fitBounds(points, { padding: [28, 28] });
  }, [map, points]);
  return null;
}

function ShipmentMap({ shipment }) {
  const [route, setRoute] = useState([]);
  const [routeMessage, setRouteMessage] = useState("");
  const pickup = pointFor(shipment.pickupAddress);
  const delivery = pointFor(shipment.deliveryAddress);
  const points = useMemo(() => [pickup, delivery].filter(Boolean), [pickup?.[0], pickup?.[1], delivery?.[0], delivery?.[1]]);
  const boundsPoints = useMemo(() => [...points, ...route], [points, route]);
  const shipmentLabel = shipment.trackingId || shipment._id;
  const status = shipment.currentStatus || (shipment.bookingStatus === "rejected" ? "rejected" : shipment.shipmentStatus || shipment.bookingStatus);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    let current = true;
    if (!pickup || !delivery || !shipment._id) {
      setRoute([]);
      const unresolved = [!pickup && "pickup", !delivery && "delivery"].filter(Boolean).join(" and ");
      setRouteMessage(unresolved ? `Could not locate the ${unresolved} address. Any resolved location is still shown.` : "Shipment route is unavailable.");
      return () => { current = false; };
    }
    api.get(`/shipments/${shipment._id}/route`).then((response) => {
      if (!current) return;
      setRoute(response.data.route.coordinates || []);
      setRouteMessage("");
    }).catch((error) => {
      if (!current) return;
      setRoute([]);
      setRouteMessage(error.response?.data?.message || "Road route unavailable. Pickup and destination are still shown.");
    });
    return () => { current = false; };
  }, [shipment._id, pickup?.[0], pickup?.[1], delivery?.[0], delivery?.[1]]);

  if (!points.length) return <div className="shipment-map-empty" role="status">{routeMessage || "Shipment locations are not available on the map."}</div>;

  return <div className="shipment-map-frame">
    <div className="shipment-map-label"><strong>{shipmentLabel}</strong><span>STATUS: {String(status || "pending").replaceAll("_", " ").toUpperCase()}</span></div>
    <MapContainer center={points[0]} zoom={6} scrollWheelZoom={false} className="shipment-map">
      <FitBounds points={boundsPoints} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        eventHandlers={{ tileerror: () => setTileError(true), tileload: () => setTileError(false) }}
      />
      {pickup && <Marker position={pickup} icon={icon}><Tooltip permanent direction="top">Pickup</Tooltip><Popup><strong>Pickup · {shipmentLabel}</strong><br />{shipment.pickupAddress.street}<br />{shipment.pickupAddress.city}, {shipment.pickupAddress.state}</Popup></Marker>}
      {delivery && <Marker position={delivery} icon={icon}><Tooltip permanent direction="top">Destination</Tooltip><Popup><strong>Destination · {shipmentLabel}</strong><br />{shipment.deliveryAddress.street}<br />{shipment.deliveryAddress.city}, {shipment.deliveryAddress.state}</Popup></Marker>}
      {route.length > 1 && <Polyline positions={route} pathOptions={{ color: "#244be8", weight: 4 }} />}
    </MapContainer>
    <div className="shipment-map-caption">{tileError && <span role="status">Map tiles are unavailable. Location markers and any loaded route remain available.</span>}{routeMessage && <span role="status">{routeMessage}</span>}<span>Map data © OpenStreetMap contributors · Routing by OSRM</span></div>
  </div>;
}

export default ShipmentMap;
