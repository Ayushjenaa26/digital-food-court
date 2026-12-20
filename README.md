# Digital Food Court

Digital Food Court is a MERN-stack ordering platform for the food court of a shopping mall or a tech park, where many independent restaurants share one floor and one set of visitors.

Think of lunchtime in a tech park. A team of four sits down together: one wants biryani from Spice Route, one wants momos from Dragon Wok, one wants a pizza from Pizza Piazza. Without this app they queue at three counters and pay three times. With it, one person opens the app, **adds dishes from all three restaurants to a single cart, and pays once**. The app creates **one parent order** (for example `DFC-7K3QX9PA`) made of **one child order per restaurant** (`-1`, `-2`, `-3`).

Each restaurant is its own business with its own kitchen. It sees and manages **only its own child order**: it accepts or rejects it, prepares it, and marks it ready, all independently of the others. Because the restaurants cook at different speeds, there is no shared pickup point. When a restaurant's food is ready the customer is notified and **collects it straight from that restaurant's counter**, quoting the order number. If one restaurant cannot fulfil its part, only that part is refunded, and the other restaurants carry on.

The mall or tech-park operator is the **admin**. They onboard restaurants, set commission rates, and watch orders, revenue, refunds, commission and settlements across the whole food court.

> **Payments are a development-only simulation.** No real money moves, no real payout happens, and settlements are bookkeeping marks only.

## Demo

Screenshots from the running app (development data, simulated payment).

| Sign in | Admin dashboard |
|---|---|
| ![Sign in](docs/screenshots/01-login.png) | ![Admin dashboard](docs/screenshots/02-admin-dashboard.png) |

**Admin: restaurant management** (commission, active switch, last-30-day sales)

![Admin restaurants](docs/screenshots/03-admin-restaurants.png)

**Restaurant: overview and incoming orders** (a restaurant sees only its own order, with the parent order number as the pickup reference)

![Restaurant overview](docs/screenshots/04-restaurant-overview.png)
![Restaurant orders](docs/screenshots/05-restaurant-orders.png)

**Customer: one cart with items from several restaurants, then one payment and one confirmation with a child order per restaurant**

![Customer cart](docs/screenshots/06-customer-cart.png)
![Order confirmed](docs/screenshots/07-order-confirmed.png)

## Contents

1. [Features](#features) · 2. [Pickup workflow](#how-pickup-works) · 3. [Architecture](#architecture) · 4. [Folder structure](#folder-structure) · 5. [Tech stack](#tech-stack) · 6. [Install and run](#install-and-run) · 7. [Environment variables](#environment-variables) · 8. [MongoDB setup](#mongodb-setup) · 9. [Seed data and test accounts](#seed-data-and-test-accounts) · 10. [API](#api) · 11. [Real-time events](#real-time-events) · 12. [Security](#security) · 13. [Testing](#testing) · 14. [Known limitations](#known-limitations)

## Features

| Role | What they can do |
|---|---|
| **Customer** | Register / log in, browse and search restaurants, multi-restaurant cart, one checkout with one simulated payment, order confirmation, live order tracking per restaurant, cancel while nothing has been accepted, notification bell and history |
| **Restaurant** | Own profile and open/closed switch, menu and category management, image upload, availability toggle, incoming orders with Accept / Reject (with reason) / Preparing / Ready / Completed, order history, live "new order" alerts |
| **Admin** | Restaurant management (create, activate / deactivate, commission rate), dashboard, revenue (daily / weekly / monthly), restaurant performance, commission and refund reports, simulated settlements, sponsored listings |

Other behaviour worth knowing:

* Prices, taxes, the convenience fee, discounts, commission and totals are **always computed on the server from MongoDB**. Anything the browser sends for these is ignored.
* Checkout is **idempotent**: the same idempotency key can never create a second order or a second charge, including when sent in parallel.
* If one restaurant rejects its part, **only that part is refunded** (a simulated partial refund) and the other restaurants carry on unaffected.
* Money is stored as integer paise, so totals never drift by rounding.

## How pickup works

There is **no central counter, no pickup staff role and no QR / pickup code**. Collection is per restaurant:

1. The customer pays once. The order page lists each restaurant with its location (for example "Spice Route, Counter 1, Ground Floor") and the order number to quote.
2. Each restaurant moves **its own** child order through `PENDING → ACCEPTED → PREPARING → READY_FOR_PICKUP → COMPLETED` (or `PENDING → REJECTED`). Each step is independent of the other restaurants.
3. When a restaurant marks its order **READY_FOR_PICKUP** the customer is notified: *"Collect it from {restaurant} ({location})"*.
4. The customer goes to that restaurant, quotes the order number, and receives the food. The restaurant then marks the order **COMPLETED** (allowed only from READY_FOR_PICKUP). The customer is notified that this restaurant's order was collected.
5. The **parent order status is derived from its children** and is never set directly:

| Children | Parent status |
|---|---|
| all `PENDING` | `PLACED` |
| at least one accepted or later, none `COMPLETED` | `PREPARING` |
| at least one `COMPLETED`, others still open | `PARTIALLY_COMPLETED` |
| every non-rejected child `COMPLETED` (rejected ones are ignored) | `COMPLETED` |
| every child `REJECTED` | `CANCELLED` |

## Architecture

```
Browser (React SPA, Vite)
   |  REST /api  (JWT in httpOnly cookie, or Bearer header)      Socket.IO /socket.io (same auth)
   v
Express 5 API  ──  routes → middleware (auth, RBAC, ownership, validation, sanitize) → controllers → services → Mongoose models
   v
MongoDB (Atlas or local; transactions need a replica set, which Atlas provides)
```

* **Layers:** routes only wire middleware; controllers are thin; business rules live in `services/`.
* **Checkout / payment:** `services/checkout.service.js` prices the cart from the DB, creates a `PENDING` payment (unique per `(userId, idempotencyKey)`, and only one pending payment per user), asks the simulated gateway, and on success places the order in **one MongoDB transaction** (parent order, child orders, payment link, cart clearing). If order placement fails after a successful charge, the payment is automatically refunded.
* **Order workflow:** `services/restaurantOrder.service.js` holds the allowed transitions. A conditional `updateOne` is the race guard, so two concurrent updates cannot both win. The parent status is recomputed from the children after every change.
* **Refunds:** rejecting a child creates a `Refund` (unique per child), moves the payment to `PARTIALLY_REFUNDED` or `REFUNDED`, and reverses that restaurant's commission. The convenience fee is refunded only if **every** child is rejected.
* **Notifications:** persisted in MongoDB (unique per `(userId, dedupeKey)`), then pushed over Socket.IO. Rooms are assigned by the server from the verified JWT; clients cannot join rooms. Socket payloads carry ids and statuses only.
* **Reports:** admin figures are MongoDB aggregations over real orders, payments and refunds. Revenue counts confirmed children; "earned by the restaurant" counts only `COMPLETED` children.

## Folder structure

```
digital-food-court/
├─ README.md
├─ server/
│  ├─ server.js, app.js          entry point, Express app (helmet, CORS, rate limits, sanitize)
│  ├─ config/                    env validation, db, pricing, socket
│  ├─ controllers/               thin HTTP handlers
│  ├─ services/                  business logic (auth, cart, checkout, orders, notifications, reports, settlements)
│  ├─ models/                    Mongoose schemas (User, Restaurant, MenuItem, Cart, Payment, Order, RestaurantOrder, Refund, Notification, Settlement, SponsoredListing, ...)
│  ├─ routes/                    route tables
│  ├─ middleware/                auth, RBAC, restaurant ownership, objectId, validation, sanitize, errors
│  ├─ scripts/                   seed, migrate-phase9, test-phase2 ... test-phase9
│  └─ uploads/                   uploaded images (git-ignored)
└─ client/
   └─ src/
      ├─ pages/                  customer/, restaurant/, restaurants/, admin/, Login, Register, Notifications ...
      ├─ components/, layouts/   shared UI, role layouts
      ├─ context/, hooks/        auth, cart, notifications (Socket.IO)
      └─ services/, utils/       axios API wrappers, helpers
```

## Tech stack

* **Client:** React 19, Vite, Tailwind CSS 4, react-router-dom 7, axios, react-hot-toast, lucide-react, recharts, socket.io-client
* **Server:** Node.js, Express 5, Mongoose 9, JSON Web Tokens, bcryptjs (cost 12), helmet, express-rate-limit, multer, Socket.IO
* **Database:** MongoDB (Atlas or a local replica set)

## Install and run

Requirements: Node.js 20+, npm, and a MongoDB database (see [MongoDB setup](#mongodb-setup)).

```bash
# 1. Backend
cd server
npm install
cp .env.example .env        # then edit .env: set MONGODB_URI and JWT_SECRET (see below)
npm run seed                # sample restaurants, menus and accounts (development only)
npm run dev                 # API on http://localhost:5000   (use `npm start` for a plain run)

# 2. Frontend (a second terminal)
cd client
npm install
npm run dev                 # app on http://localhost:5173
```

Open <http://localhost:5173>. The Vite dev server proxies `/api`, `/uploads` and `/socket.io` to the backend on port 5000, so no extra frontend configuration is needed in development.

Production build of the client: `cd client && npm run build` (output in `client/dist`).

## Environment variables

### Server (`server/.env`, git-ignored; template in `server/.env.example`)

| Variable | Required | Meaning |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | **At least 32 characters.** Generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | no | Token lifetime, default `7d` |
| `PORT` | no | Default `5000` |
| `NODE_ENV` | no | `development` (default) or `production` |
| `CLIENT_URL` | **yes in production** | The single allowed CORS origin. Defaults to `http://localhost:5173` in development |
| `TRUST_PROXY` | no | Number of reverse proxies in front of the API (or `loopback`). Set it behind a load balancer so rate limits see the real client IP |
| `TAX_LABEL`, `TAX_RATE_PERCENT` | no | Checkout tax, default `GST` / `5` (the seed sets per-restaurant tax) |
| `CONVENIENCE_FEE_PAISE` | no | Flat convenience fee per checkout in paise (`1000` = Rs 10) |
| `DISCOUNT_PERCENT` | no | Optional platform discount, default `0` |
| `ALLOW_SIMULATED_PAYMENTS` | no | The payment gateway is a simulation and is **disabled when `NODE_ENV=production`** unless this is `true` |
| `REPORT_TIMEZONE` | no | IANA timezone used to bucket admin reports by day/week/month, default `Asia/Kolkata` |

Never commit `.env`. If a database password was ever shared in chat or a repo, rotate it.

### Client (`client/.env`, optional)

| Variable | Meaning |
|---|---|
| `VITE_API_URL` | API base URL, default `http://localhost:5000/api` |
| `VITE_SOCKET_URL` | Socket.IO origin, default the page origin (`/`, which the Vite proxy forwards) |

## MongoDB setup

* **Atlas (recommended):** create a free cluster, add a database user, allow your IP under *Network Access*, copy the `mongodb+srv://...` string into `MONGODB_URI` and append the database name, e.g. `.../digital-food-court`. Atlas is a replica set, so the transactions used by checkout work.
* **Local:** checkout uses transactions, so a **standalone `mongod` will not work**. Run a single-node replica set (`mongod --replSet rs0`, then `rs.initiate()` once) and use `mongodb://127.0.0.1:27017/digital-food-court?replicaSet=rs0`.

Indexes are created automatically by Mongoose on start-up. Notable ones: unique `(userId, idempotencyKey)` and one pending payment per user (payments), unique `(userId, dedupeKey)` and `(userId, createdAt)` (notifications), `(restaurantId, preparationStatus, createdAt)` (restaurant order queues), `parentOrderId`, `customerId`, unique order numbers, one refund per child order.

If you are upgrading a database from an earlier build that still contains retired data (pickup staff users, old status names, old fields), run `npm run migrate:phase9` once in `server/`. It is idempotent.

## Seed data and test accounts

`npm run seed` is **development only** and refuses to run when `NODE_ENV=production`. It is safe to re-run. Password for every account: `Password@123`.

| Role | Email |
|---|---|
| Admin | `admin@foodcourt.local` |
| Restaurant: Spice Route | `spiceroute@foodcourt.local` |
| Restaurant: Dragon Wok | `dragonwok@foodcourt.local` |
| Restaurant: Pizza Piazza | `pizzapiazza@foodcourt.local` |
| Customer | `alice@foodcourt.local`, `bob@foodcourt.local` |

Restaurant owners only ever see their own restaurant. Anyone can also create a customer account on the Register page (the role cannot be chosen by the client).

## API

Base URL `http://localhost:5000/api`. Responses are JSON `{ success, ... }`; errors are `{ success: false, message, errors? }`. `GET /health` is public.

**Auth** (`/auth`): `POST /register`, `POST /login`, `POST /logout`, `GET /me`.

**Public browsing:** `GET /restaurants` (filters: `search`, `cuisine`, `vegetarian=true`, `open=true`), `GET /restaurants/cuisines`, `GET /restaurants/:id` (profile plus menu).

**Customer** (role `CUSTOMER`):

| Method and path | Purpose |
|---|---|
| `GET / DELETE /cart` | Cart grouped by restaurant, re-priced from the live menu |
| `POST /cart/items` | `{ menuItemId, quantity }` (price is never accepted) |
| `PUT / DELETE /cart/items/:id` | Change quantity / remove |
| `DELETE /cart/restaurant/:restaurantId` | Remove one restaurant's items |
| `POST /cart/validate` | Stateless check of a list of items |
| `GET /checkout` | Server-side price preview |
| `POST /checkout/pay` | `{ idempotencyKey, paymentMethod, simulateOutcome }`. `simulateOutcome` (`SUCCESS`/`FAILED`) exists only for the simulated gateway. One parent order and one child per restaurant on success, 402 on a failed payment |
| `GET /orders/:id` | Own order with its children, items, locations and payment |
| `POST /orders/:id/cancel` | Only while every child is still `PENDING` |
| `GET /payments/:id` | Own payment |

**Restaurant** (role `RESTAURANT`, scoped to the logged-in owner's restaurant): `GET / PUT /my-restaurant`, `GET /my-restaurant/stats`, menu: `GET /my-restaurant/menu`, `POST /categories`, `PUT / DELETE /categories/:id`, `POST /items`, `PUT / DELETE /items/:id`, `PATCH /items/:id/availability`; orders: `GET /my-restaurant/orders?group=new|accepted|preparing|ready|completed|rejected|history`, `GET /orders/summary`, `GET /orders/:id`, `PATCH /orders/:id/status` with `{ status, reason? }` (a reason of 3 to 300 characters is required for `REJECTED`). Uploads: `/uploads`.

**Admin** (role `ADMIN`, all under `/admin`): `GET / POST /restaurants`, `GET / PUT / DELETE /restaurants/:id`, `PATCH /restaurants/:id/status`, `PATCH /restaurants/:id/commission`; `GET /dashboard/summary`, `GET /dashboard/charts`; `GET /reports/revenue`, `/reports/restaurant-sales`, `/reports/commission`, `/reports/refunds` (all take `from`, `to`, and `period` for revenue); `GET /performance/restaurants`, `GET /restaurants/:id/sales`; settlements: `GET /settlements/ledger`, `GET /settlements`, `POST /settlements/generate`, `POST /settlements/simulate-settle`, `POST /settlements/:id/simulate-settle`; sponsored listings: `GET / POST /sponsored`, `PATCH /sponsored/:id/cancel`.

**Notifications** (any logged-in user): `GET /notifications` (`unread=true`, `page`, `limit`), `PATCH /notifications/:id/read`, `POST /notifications/read-all`.

## Real-time events

Socket.IO authenticates the handshake with the same JWT (cookie or `auth.token`). The server places each socket in rooms itself: `user:{id}`, `customer:{id}`, `restaurant:{restaurantId}` and `admin`. Events: `notification` (a stored notification) and `order:update` (ids and statuses only).

Notification types: `ORDER_CONFIRMED`, `ORDER_ACCEPTED`, `ORDER_REJECTED`, `PREPARATION_STARTED`, `FOOD_READY`, `ORDER_COLLECTED` (one restaurant's order was collected), `ORDER_COMPLETED` (the whole parent order is complete), `ORDER_CANCELLED`, plus `NEW_ORDER` and `CUSTOMER_CANCELLED` for restaurants. Because notifications are stored, anything missed while offline is shown after reconnecting.

## Security

* **Authentication:** bcrypt (cost 12) password hashes that are never returned; JWT signed with a secret of at least 32 characters; httpOnly cookie (SameSite=Lax in development, None+Secure in production) plus Bearer support; `alg=none` and tampered tokens are rejected; the same message for an unknown user and a wrong password.
* **Authorization:** role checks on every router; restaurant routes resolve the restaurant from the logged-in owner and ignore any `restaurantId` sent by the client; customers can read only their own orders and payments (other people's ids return 404).
* **Never trusted from the client:** prices, totals, tax, fees, commission, payment status, role and ownership.
* **Input handling:** field validation, ObjectId checks on every `:id`, quantity limits, a body-size limit, and a guard that returns 400 for any key starting with `$` or containing `.` (NoSQL operator injection such as `{"email":{"$ne":""}}` or `?search[$ne]=x`).
* **Rate limiting:** login (failed attempts only), registration, and a per-customer limit on `POST /checkout/pay`.
* **Other:** helmet headers, CORS limited to `CLIENT_URL`, stack traces appear in error responses only when `NODE_ENV=development`, secrets only in `.env`, the simulated gateway disabled in production by default.

## Testing

The test scripts talk to the **real API and the real database**, so start the backend first (`npm run dev` in `server/`) and run `npm run seed` once. They create their own orders and customers and remove them afterwards. Run from `server/`:

```bash
npm run test:phase2   # restaurants, menus, browsing, seed accounts
npm run test:phase3   # cart
npm run test:phase4   # pricing, checkout, simulated payment, idempotency, concurrency
npm run test:phase5   # restaurant order workflow, parent status, rejection and partial refund
npm run test:phase7   # admin dashboard, revenue, settlements, reports
npm run test:phase8   # Socket.IO notifications (needs the API on :5000)
npm run test:phase9   # end-to-end journey, edge cases and security checks
```

Frontend: `cd client && npm run lint && npm run build`.

## AI development experience

This project was built in phases with **Code0** (an AI coding assistant, running in VS Code) as a pair-programming partner. I supplied the requirements for each phase and made the product decisions; Code0 read the existing code, wrote and edited files, ran the app and the tests against the real MongoDB Atlas database, and reported what passed and failed. Five concrete tasks:

1. **Idempotent checkout and simulated payment.** Code0 implemented the checkout service: server-side pricing from MongoDB, a unique `(userId, idempotencyKey)` payment, one pending payment per user, and a MongoDB transaction that creates the parent order and the per-restaurant child orders. It then wrote a concurrency test (the same key sent six times in parallel, and six different keys at once) that proved exactly one order and one charge are created.
2. **Restaurant order workflow with partial refunds.** It built the status state machine (`PENDING → ACCEPTED → PREPARING → READY_FOR_PICKUP → COMPLETED`, or `REJECTED`) with a conditional-update race guard, the derived parent status, and the refund and commission reversal when one restaurant rejects. Tests check that a rejection never affects the other restaurants.
3. **Real-time notifications with Socket.IO.** It designed JWT-authenticated sockets with server-assigned rooms, persisted notifications in MongoDB so missed events reappear after reconnecting, and the bell, toast and history UI. It verified the behaviour with scripted socket clients and a headless-Chrome run with several browsers logged in at once.
4. **Changing the architecture.** When I decided that customers should collect directly from each restaurant, Code0 removed the central-pickup design everywhere: models, APIs, roles, notifications, UI and tests. It also wrote an idempotent migration script for existing data and rewrote the affected test suites.
5. **QA and security review.** For the final phase it wrote an end-to-end test of the whole journey plus edge cases (failed and duplicate payments, cross-account access, forged tokens, injection payloads). That test found two real defects, which were then fixed: a restaurant that closed after an item was added could still be charged, and `?search[$ne]=x` was not rejected.

**How the AI output was checked.** Nothing was accepted on trust: every phase has a test script in `server/scripts/` that runs against the live API and database (see [Testing](#testing)), and the UI was exercised in a real browser. Secrets stay in the git-ignored `.env`, and design decisions (roles, pickup model, simulated payments) were mine. AI-written code can still contain mistakes, which is why the tests and the review of limitations below matter.

## Known limitations

* The payment gateway and settlements are simulations by design; there is no real payment provider, payout or refund to a bank.
* Order pickup relies on the restaurant staff checking the order number; there is no electronic verification.
* There is no email / SMS delivery; notifications are in-app only.
* Image uploads are stored on the local disk (`server/uploads`), which is not suitable for a multi-server deployment.
* The automated tests are API-level scripts that run against a live database, not a mocked unit-test framework.
