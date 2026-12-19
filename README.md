# ShipEase

ShipEase is a web-based shipment booking and transport operations platform built with the MERN stack. Customers create and track bookings, managers review bookings and assign drivers, and drivers record shipment progress. The application also provides role-protected shipment analytics, address lookup, route maps, and persistent in-app notifications.

> ShipEase displays shipment status and a planned road route. It does not implement live vehicle GPS tracking or real-time location streaming.

## Problem and objectives

Shipment workflows often span disconnected booking forms, approval steps, driver handoffs, and customer status checks. ShipEase brings those steps into one role-based application. Its objectives are to:

- Capture validated pickup, delivery, and package information.
- Keep customer shipment records isolated by authenticated ownership.
- Give managers tools to review, approve, reject, search, filter, and assign bookings.
- Let assigned drivers record progress through the supported delivery sequence.
- Present shipment history, address locations, route information, and operational totals.
- Notify relevant users when shipment events occur.

## Features by role

### Customer

- Register and sign in with an account.
- Book a shipment with contact details, street/locality, city/district, state, PIN code, package details, and optional instructions.
- Look up Indian PIN code post offices and choose a locality; state and district lists are retrieved from a geographic administrative data service.
- View only the customer’s own shipment list and summary counts.
- Search the customer’s loaded shipments by tracking ID in the tracking page.
- View status history, pickup and delivery addresses, shipment details, map markers, and a road route when the required location and provider data are available.
- Read and manage in-app notifications.

### Manager and admin

- Review pending bookings and approve or reject them. A rejection reason is required.
- View a paginated shipment list and search by tracking ID or customer name.
- Filter by booking status, shipment status, and assigned driver.
- View active drivers and assign an approved shipment to a driver.
- View shipment details, recorded progress, and map information.
- Open shipment analytics.

The manager/admin API currently operates over the global shipment collection. There is no company or tenant scope in the data model.

### Driver

- View shipments assigned to the authenticated driver.
- View shipment pickup and delivery details, progress history, and map information.
- Advance an approved assigned shipment through the permitted sequence: `picked_up` → `in_transit` → `out_for_delivery` → `delivered`.
- Record each status change with a timestamp. Delivery also sets `deliveredAt`.

## Technology stack

| Area | Technologies in this repository |
| --- | --- |
| Frontend | React 19, Vite 8, React Router 7, Axios |
| Maps | Leaflet, React Leaflet, OpenStreetMap tiles |
| Backend | Node.js, Express 5, CommonJS modules |
| Database | MongoDB with Mongoose |
| Authentication | JWT, bcryptjs, role middleware |
| Address data | India Post PIN lookup API and India LGD administrative directory API |
| Geocoding and routes | Nominatim and OSRM public services by default |
| Tests | Node.js built-in test runner (`node:test`) |

## Architecture overview

The React application calls the Express API through the shared Axios instance in `client/src/services/api.js`. The instance adds the saved JWT as a bearer token. Express route modules apply authentication and role checks before invoking controllers. Controllers use Mongoose models and services for database work, notifications, address geocoding, and route requests.

```mermaid
flowchart LR
  React[React frontend<br/>React Router and Leaflet] --> Axios[Shared Axios client<br/>Bearer JWT]
  Axios --> Express[Express API]
  Express --> Middleware[Authentication and role middleware]
  Middleware --> Controllers[API controllers]
  Controllers --> Mongo[(MongoDB via Mongoose)]
  Controllers -->|Address geocoding| Nominatim[Nominatim]
  Nominatim -->|Coordinates| Controllers
  Controllers -->|Road route request| OSRM[OSRM routing service]
  OSRM -->|Route geometry| Controllers
  Controllers -->|PIN and administrative lookup| Location[Postal and state/district services]
  Location --> Controllers
  Leaflet[Leaflet map in React] -->|Map tiles| OSM[OpenStreetMap]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for request flow, model relationships, authorization boundaries, and the shipment lifecycle.

## Repository structure

```text
ShipEase/
├── README.md
├── CODE0_DEVELOPMENT_LOG.md
├── docs/
│   └── ARCHITECTURE.md
├── client/
│   ├── public/
│   └── src/
│       ├── components/       # Authentication, dashboard, shipment, notification UI
│       ├── context/          # AuthContext
│       ├── layouts/          # Shared dashboard layout
│       ├── pages/            # Customer, manager, driver, analytics, auth pages
│       ├── services/         # Axios API and Indian location lookup helpers
│       ├── App.jsx           # Client routes and role guards
│       └── main.jsx          # React entry point and providers
└── server/
    ├── config/               # MongoDB connection
    ├── controllers/          # Auth, shipment, location, analytics, notification logic
    ├── middleware/           # JWT authentication and role authorization
    ├── models/               # User, Shipment, Notification schemas
    ├── routes/               # Express API route modules
    ├── scripts/              # Interactive manager and driver account creation
    ├── services/             # Geocoding/routing and notification services
    ├── tests/                # Backend automated tests
    └── server.js              # API startup and route mounting
```

## Prerequisites

- Node.js and npm compatible with the installed Vite and Express packages.
- A reachable MongoDB deployment (local MongoDB or MongoDB Atlas).
- Network access to the configured postal, administrative-directory, geocoding, routing, and map-tile services for those optional external integrations.

There is no root-level `package.json`; install and run the frontend and backend from their own directories.

## Installation and environment configuration

Clone the GitHub repository:

```bash
git clone https://github.com/adityaagarwal88888-prog/Shipease.git
cd Shipease
```

From the repository root, install backend dependencies and create the local environment file:

```bash
cd server
npm install
nano .env
```

Add the following values, replacing placeholders with your own configuration:

```dotenv
PORT=5000
MONGO_URI=<your-mongodb-connection-string>
JWT_SECRET=<your-generated-random-secret>
CLIENT_URL=http://localhost:5173
```

`MONGO_URI` must point to a MongoDB database you can access. For a locally running MongoDB server, a development URI can be:

```text
mongodb://127.0.0.1:27017/shipease
```

For MongoDB Atlas or another hosted MongoDB deployment, use the connection URI from your own database provider, for example:

```text
mongodb+srv://<db-user>:<db-password>@<your-cluster-host>/<database>?retryWrites=true&w=majority
```

Replace every angle-bracket placeholder. URL-encode special characters in database usernames or passwords when required by the URI format. Generate a private JWT secret on your own machine with Node.js:

```bash
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
```

Copy that command’s local output into `JWT_SECRET`. **Use your own MongoDB credentials and generated secret. Do not paste real credentials into public issues, commit them, or share them with this repository.** `server/.env` is ignored by Git; the application does not include a tracked `.env.example` file.

The backend reads these required variables:

| Variable | Purpose |
| --- | --- |
| `PORT` | Backend listen port; defaults to `5000`. |
| `MONGO_URI` | Your MongoDB connection string. |
| `JWT_SECRET` | Secret used to sign and verify JWTs. |
| `CLIENT_URL` | Allowed frontend origin for backend CORS; use `http://localhost:5173` for the commands below. |

Optional provider variables supported by the current source:

| Variable | Default / purpose |
| --- | --- |
| `INDIA_LGD_API_BASE_URL` | Defaults to `https://india-lgd-index-api.vercel.app/v1` for state/district data. |
| `GEOCODER_BASE_URL` | Defaults to the Nominatim search service. |
| `GEOCODER_USER_AGENT` | Optional User-Agent value for geocoder requests. |
| `ROUTING_BASE_URL` | Defaults to the public OSRM driving-route endpoint. |
| `ROUTING_USER_AGENT` | Optional User-Agent value for routing requests. |

Open a second terminal at the repository root and install frontend dependencies:

```bash
cd client
npm install
```

The Axios base URL is currently fixed in `client/src/services/api.js` at `http://localhost:5000/api`; the source has no frontend API URL environment variable. The Vite command below fixes its port at `5173` so its origin matches `CLIENT_URL`. If that port is occupied, stop the other process before starting Vite.

## Run ShipEase locally

Start the backend in one terminal from the repository root:

```bash
cd server
npm run dev
```

This command is defined by `server/package.json` and runs `nodemon server.js`. The server connects to `MONGO_URI` before listening and uses port `5000` unless `PORT` is set. Check the API root at [http://localhost:5000/](http://localhost:5000/).

Start the frontend in another terminal from the repository root:

```bash
cd client
npm run dev -- --port 5173 --strictPort
```

This passes the port options to the `vite` development script defined in `client/package.json`. Open [http://localhost:5173/](http://localhost:5173/) in your browser. Registration creates customer accounts. Manager and driver accounts are provisioned through the interactive scripts, not through public registration:

```bash
cd server
node scripts/createManager.js
node scripts/createDriver.js
```

The scripts connect using `MONGO_URI` and prompt for account details. Run them individually.

## API overview

Except for registration and login, endpoints below require `Authorization: Bearer <JWT>`. Role restrictions are enforced by backend middleware. All routes are mounted under `/api`.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /api/auth/register` | Public | Register a customer. |
| `POST /api/auth/login` | Public | Authenticate and receive a JWT and user object. |
| `GET /api/users/profile` | Authenticated | Return the current user profile. |
| `GET /api/users/management` | Manager/admin | Verify management access. |
| `POST /api/shipments` | Customer | Create a shipment; ownership comes from the JWT user. |
| `GET /api/shipments/mine` | Customer | List only the authenticated customer’s shipments. |
| `GET /api/shipments` | Manager/admin | List shipments with optional `search`, `bookingStatus`, `shipmentStatus`, `driverId`, `page`, and `limit` query parameters. |
| `GET /api/shipments/pending` | Manager/admin | List pending bookings. |
| `PATCH /api/shipments/:id/approve` | Manager/admin | Approve a pending booking. |
| `PATCH /api/shipments/:id/reject` | Manager/admin | Reject a pending booking with `{ "reason": "..." }`. |
| `GET /api/shipments/drivers` | Manager/admin | List active driver accounts. |
| `PATCH /api/shipments/:id/assign` | Manager/admin | Assign an approved shipment with `{ "driverId": "..." }`. |
| `GET /api/shipments/assigned` | Driver | List shipments assigned to the current driver. |
| `PATCH /api/shipments/:id/status` | Assigned driver | Submit the next permitted `{ "status": "..." }` value. |
| `GET /api/shipments/:id` | Owner, assigned driver, manager/admin | Read shipment details and history; customer/driver ownership is checked in the controller. |
| `GET /api/shipments/:id/route` | Owner, assigned driver, manager/admin | Get a road route for resolved shipment coordinates. |
| `GET /api/analytics/shipments` | Manager/admin | Get aggregate shipment counts and delivery completion rate. |
| `GET /api/locations/pincode/:pincode` | Customer | Look up Indian post offices for a six-digit PIN. |
| `GET /api/locations/states` | Customer | Retrieve the state/union territory directory. |
| `GET /api/locations/districts?state=<code>` | Customer | Retrieve districts for an administrative state code. |
| `GET /api/notifications` | Authenticated | Get the current user’s paginated notifications and unread count. |
| `GET /api/notifications/unread-count` | Authenticated | Get the current user’s unread count. |
| `PATCH /api/notifications/:id/read` | Authenticated | Mark an owned notification as read. |
| `PATCH /api/notifications/read-all` | Authenticated | Mark all notifications for the current user as read. |

The customer tracking screen searches the customer’s own `GET /api/shipments/mine` response by tracking ID. There is no public tracking endpoint that accepts an arbitrary tracking number.

## Tests and checks

Run the backend test suite:

```bash
cd server
npm test
```

The backend script runs Node’s built-in test runner over `server/tests`. Tests cover authentication/access behavior, shipment workflows and ownership, manager filters, analytics responses, location lookup, notification behavior, and geocoding/route failure paths. Tests use mocked models and provider calls where appropriate; they are not a substitute for a database-backed deployment test.

Build the frontend for production:

```bash
cd client
npm run build
```

Run the configured frontend lint command:

```bash
cd client
npm run lint
```

### Latest Verification

- Backend tests: **63 passed, 0 failed**. Tests use mocks for database and external-service interactions where appropriate.
- Frontend production build: **successful** (`npm run build`).
- `git diff --check`: **passed**.

## Screenshots

### Authentication

![ShipEase login screen](docs/screenshots/login.png)

### Customer Operations

#### Customer dashboard

![Customer dashboard overview](docs/screenshots/customer-dashboard.png)

#### Customer shipment details

![Customer shipment details](docs/screenshots/customer-shipment.png)

### Manager Operations

#### Manager dashboard

![Manager dashboard overview](docs/screenshots/manager-dashboard.png)

#### Manager shipment operations

![Manager shipment operations](docs/screenshots/manager-shipments.png)

### Shipment Tracking

#### Tracking lookup and status history

![Shipment tracking page](docs/screenshots/track-shipment.png)

#### Shipment map

![Shipment map with pickup and delivery route](docs/screenshots/shipment-map.png)

No hosted demo URL is currently documented.

## AI-assisted development with Code0

Code0 was used as an iterative development assistant for planning, implementation support, code review, debugging, and test refinement across the project stages listed in [CODE0_DEVELOPMENT_LOG.md](CODE0_DEVELOPMENT_LOG.md). The committed source and tests describe the resulting implementation; the repository does not contain Code0 prompt transcripts or per-line attribution. AI assistance is not presented as independent verification: the development log identifies the checks represented by repository tests and distinguishes those from undocumented manual or production testing.

## GitHub repository

Source repository: [github.com/adityaagarwal88888-prog/Shipease](https://github.com/adityaagarwal88888-prog/Shipease)
