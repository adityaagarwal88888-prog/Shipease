# ShipEase Architecture

This document describes the implementation present in the repository. It does not imply deployment, tenant isolation, live GPS, or real-time event delivery.

## System overview

```mermaid
flowchart LR
  subgraph Browser[React browser application]
    Pages[Customer, manager, driver, analytics and auth pages]
    Auth[AuthContext and route guards]
    Axios[Shared Axios API client]
    Maps[Leaflet shipment map]
    Pages --> Auth
    Pages --> Axios
    Pages --> Maps
  end

  subgraph API[Express API]
    Routes[Mounted route modules]
    Middleware[JWT protect and role authorization]
    Controllers[Controllers]
    Services[Geocoding, routing and notification services]
    Routes --> Middleware --> Controllers
    Controllers --> Services
  end

  DB[(MongoDB / Mongoose)]
  Postal[India Post PIN service]
  LGD[India administrative directory]
  Nominatim[Nominatim geocoder]
  OSRM[OSRM road routing]
  OSM[OpenStreetMap tiles]

  Axios -->|HTTP + bearer JWT| Routes
  Controllers --> DB
  Services --> DB
  Controllers --> Postal
  Controllers --> LGD
  Services --> Nominatim
  Services --> OSRM
  Maps --> OSM
```

The frontend is a Vite application whose shared entry point is `client/src/main.jsx`. `AuthProvider` wraps the router. `client/src/App.jsx` maps URLs to pages and applies client-side role guards. API authorization is independently enforced by Express and must be treated as the security boundary.

The backend starts in `server/server.js`, loads `server/.env`, configures JSON parsing and CORS, mounts route modules under `/api`, connects to MongoDB, and then listens on `PORT` (default `5000`). The frontend Axios client currently targets `http://localhost:5000/api` directly.

## Request and response flow

1. A page calls the shared Axios instance in `client/src/services/api.js`.
2. The Axios request interceptor reads `token` from browser local storage and, when present, adds `Authorization: Bearer <token>`.
3. Express dispatches the URL to a module mounted in `server/server.js`.
4. Protected routes run `protect`, which verifies the JWT, loads the current active user from MongoDB, excludes the password from that document, and assigns it to `req.user`.
5. Role-restricted routes then run `authorize(...)`. Controllers use `req.user` for ownership decisions, validate input, query or update Mongoose models, and return JSON responses.
6. The React page parses the endpoint’s response and displays loading, empty, success, and error states as implemented by that page.

Registration and login are public endpoints. Registration creates customer accounts; manager and driver accounts are created with interactive server scripts. JWTs are signed with `JWT_SECRET` and expire after seven days. `AuthContext` stores the token in local storage, exposes login/register/logout, and restores a user on startup through `GET /api/users/profile`.

`ProtectedRoute` prevents a user from opening a page for a role not allowed by the client router. This improves navigation but does not replace server-side middleware. Backend controllers also constrain customer shipment queries to `req.user._id` and driver queries to the current assigned driver. Manager/admin shipment and analytics queries currently have global scope; the schema does not define a tenant or organization boundary.

## Frontend modules and routes

| URL | Page | Allowed roles |
| --- | --- | --- |
| `/login` | Login | Public |
| `/register` | Customer registration | Public |
| `/` and `/dashboard` | Redirect by current role | Authenticated |
| `/customer` | Customer overview and booking | Customer |
| `/customer/shipments` | Customer shipment register | Customer |
| `/customer/track` | Tracking ID lookup within the customer’s own shipments | Customer |
| `/manager` | Shipment operations | Manager, admin |
| `/manager/analytics` | Shipment analytics | Manager, admin |
| `/driver` | Assigned shipment queue and status actions | Driver |

`DashboardLayout` reuses the sidebar/header. Shipment details are shared among customer, manager, and driver views; details include status history and the shared lazy-loaded Leaflet map. `ShipmentForm` handles both pickup and delivery independently. `indiaLocationService.js` reuses fetched state/district options and the authenticated API client.

## MongoDB models and relationships

### User

`User` stores name, unique normalized email, password hash, optional phone, role (`customer`, `driver`, `manager`, `admin`), and active state. The password field is excluded from normal queries. A Mongoose save hook hashes modified passwords with bcryptjs.

### Shipment

`Shipment` stores a unique generated `trackingId`, a required `customer` reference to `User`, embedded pickup and delivery address objects, package details, booking status, shipment status, `statusHistory`, optional `assignedDriver` reference to `User`, delivery metadata, rejection reason, instructions, and timestamps.

Each embedded address stores contact name/phone, street, locality, city/district, state, PIN, country, and optional latitude/longitude. Address subdocuments have no separate MongoDB identity. Package details (description, weight, quantity, package type) are embedded as well.

`currentStatus` is a virtual, not a persisted field. It returns `rejected` for a rejected booking; otherwise a non-pending shipment status; otherwise `assigned` if a driver is assigned; otherwise `approved` or `pending` from booking state. Persisted `statusHistory` entries contain a status, timestamp, optional user reference (`updatedBy`), and note. Where legacy shipments have no history, detail/controller logic provides a derived fallback and status-changing operations seed a legacy-history event before recording new events.

### Notification

`Notification` references a recipient `User` and optionally a related `Shipment`. It stores an enumerated event type, title, message, read state, and timestamps. A compound recipient/read/time index supports a recipient’s notification feed and unread count. Read and read-all operations filter by the authenticated recipient.

### Relationship summary

```mermaid
erDiagram
  USER ||--o{ SHIPMENT : customer
  USER o|--o{ SHIPMENT : assignedDriver
  USER o|--o{ STATUS_EVENT : updatedBy
  SHIPMENT ||--o{ STATUS_EVENT : statusHistory
  USER ||--o{ NOTIFICATION : recipient
  SHIPMENT o|--o{ NOTIFICATION : relatedShipment
  SHIPMENT ||--|{ ADDRESS : embeds_pickup_and_delivery
  SHIPMENT ||--|| PACKAGE_DETAILS : embeds

  USER {
    ObjectId _id
    string name
    string email
    string role
  }
  SHIPMENT {
    ObjectId _id
    string trackingId
    ObjectId customer
    ObjectId assignedDriver
    string bookingStatus
    string shipmentStatus
  }
  STATUS_EVENT {
    string status
    Date timestamp
    ObjectId updatedBy
  }
  NOTIFICATION {
    ObjectId recipient
    ObjectId relatedShipment
    string type
    boolean isRead
  }
  ADDRESS {
    string street
    string locality
    string city
    string state
    string postalCode
    number latitude
    number longitude
  }
  PACKAGE_DETAILS {
    string description
    number weight
    number quantity
    string packageType
  }
```

`STATUS_EVENT`, `ADDRESS`, and `PACKAGE_DETAILS` in the diagram represent embedded schema structures, not standalone Mongoose collections.

## Backend API modules

All routes are mounted in `server/server.js`:

| Mount | Responsibility |
| --- | --- |
| `/api/auth` | Customer registration and login. |
| `/api/users` | Authenticated profile and manager/admin access check. |
| `/api/shipments` | Customer creation/listing, manager search and workflow actions, driver queue/status actions, protected details and route data. |
| `/api/analytics` | Manager/admin aggregate shipment counts and delivery completion rate. |
| `/api/locations` | PIN/post-office lookup and state/district lookups. |
| `/api/notifications` | Authenticated recipient feed, unread count, and read operations. |

Shipment list for managers accepts `search`, `bookingStatus`, `shipmentStatus`, `driverId`, `page`, and `limit`; the page size is capped at 50. Search matches tracking ID or customer name. The analytics controller aggregates shipment values across the collection and is protected to manager/admin roles.

Address lookup is server-proxied. PIN lookup uses `api.postalpincode.in`; state/district data defaults to the India LGD index API. State and district directory results are cached in server memory for 24 hours. Provider failures return API errors so the client can display retry/error states.

Shipment geocoding defaults to Nominatim, and driving route geometry defaults to OSRM. Geocoding result coordinates are range-checked, successful results are cached for 30 days, misses for 30 minutes, and provider requests are spaced at least one second apart per server process. Routing is also throttled and cached in process memory. Coordinates are stored on the shipment address when resolved. Public provider availability and usage limits apply. Leaflet fetches OpenStreetMap tiles in the browser. A road route is provider geometry, not a measured journey or live vehicle position.

## Shipment lifecycle

```mermaid
stateDiagram-v2
  [*] --> Pending: Customer creates booking
  Pending --> Approved: Manager approves
  Pending --> Rejected: Manager rejects with reason
  Approved --> Assigned: Manager assigns active driver
  Assigned --> PickedUp: Assigned driver records pickup
  PickedUp --> InTransit: Assigned driver records transit
  InTransit --> OutForDelivery: Assigned driver records final delivery leg
  OutForDelivery --> Delivered: Assigned driver records delivery
```

The application stores two related concepts:

- `bookingStatus`: `pending`, `approved`, or `rejected`.
- `shipmentStatus`: `pending`, `picked_up`, `in_transit`, `out_for_delivery`, `delivered`, and schema-supported administrative values `cancelled`/`exception`.

Assigning a driver records an `assigned` history entry and attaches the user reference; the `currentStatus` virtual then reports `assigned` while `shipmentStatus` remains `pending`. Drivers can only advance an approved shipment assigned to their account through the controller’s permitted next-state map. Each accepted change adds a history timestamp; delivery also sets `deliveredAt`. A manager can reassign through the assignment endpoint only while shipment progress remains pending; the manager UI currently offers assignment controls for approved shipments with no driver already assigned.

Customers track by entering a tracking ID in `/customer/track`; the browser searches only the shipment list returned for the logged-in customer. Details are subsequently fetched through the owner-scoped shipment detail endpoint. This is not a public tracking-number lookup.

## Map and location flow

At shipment creation, the backend attempts to geocode both saved addresses and stores any valid coordinates. The detail endpoint retries geocoding for addresses without valid stored coordinates and saves resolved results. The route endpoint checks the same customer/driver ownership restrictions as the detail endpoint, then requests road geometry from the routing service. The reusable `ShipmentMap` validates coordinate numbers and geographic ranges before rendering Leaflet markers. It renders a resolved marker even when the other address or road route is unavailable and displays provider/error messages. The map is accessible inside shared shipment details across customer, manager, and driver pages.

No simulated location movement or live GPS feed is implemented.

## Notification flow

Shipment controller actions save the shipment operation first and then call `notificationService`. Notification errors are logged and caught so they do not roll back or turn a successful booking/status operation into an API failure.

| Shipment event | Recipients |
| --- | --- |
| Booking created | Customer |
| Approved or rejected | Customer; rejection notification includes the reason. |
| Driver assigned | Newly assigned driver and customer. |
| Driver reassigned before progress begins | Previous driver, newly assigned driver, and customer. |
| Progress status updated | Customer. |
| Delivered | Customer and assigned driver. |

The notification API always scopes list and read operations to `req.user._id`; callers cannot read another user’s notification by supplying an ID. The web client refreshes the count at bell mount and fetches the latest first page when the panel opens. Count state is synchronized after individual and bulk read actions. This is request-driven UI refresh, not push or real-time delivery.

## Configuration and operational boundaries

The backend reads `PORT`, `MONGO_URI`, `JWT_SECRET`, and `CLIENT_URL`. Optional source-supported provider variables are `INDIA_LGD_API_BASE_URL`, `GEOCODER_BASE_URL`, `GEOCODER_USER_AGENT`, `ROUTING_BASE_URL`, and `ROUTING_USER_AGENT`. The frontend API origin is currently hardcoded in the Axios service; there is no `VITE_API_URL` configuration in the current source.

The repository has no root-level package manifest, deployment configuration, tenant model, websocket/push notification layer, or live driver GPS integration.
