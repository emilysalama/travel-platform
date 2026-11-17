# Travel Planning and Booking Platform (GIU Software Project I, Winter 2026)

NestJS + MongoDB Atlas backend (Milestone 1), evaluated through Swagger UI.

## Setup

1. Clone the repo and check out `develop`.
2. `cd backend && npm ci` (always install from the committed lockfile).
3. Copy `.env.example` to `backend/.env` and fill in the values (see Environment variables below). Get `MONGODB_URI` from the team leader privately.
4. Seed the database (once; both scripts are safe to re-run): `npm run seed:reference`, then `npm run seed:admin`.
5. `npm run start:dev`
6. Run the unit tests with `npm test`.

Swagger UI: http://localhost:3000/api/docs

## Environment variables
Defined in `.env.example`. The real `backend/.env` is never committed.

| Variable | Needed for |
|---|---|
| `PORT` | Server port (default 3000) |
| `MONGODB_URI` | Shared MongoDB Atlas connection string (required) |
| `JWT_ACCESS_SECRET` | Signs the access token cookie (required; use a long random string) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Account created by `npm run seed:admin` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Payments (Stripe test mode) |
| `FXRATES_API_KEY` | Exchange rates for itinerary budgets |
| `COOKIE_SECURE` | Defaults to true. Set to `false` only if your browser rejects Secure cookies on http://localhost |

## Seeded data
- `npm run seed:admin` creates the administrator from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (ACC-18). It is idempotent and never turns an existing non-admin account into an admin. `npm run seed:admin -- --reset-password` recovers a locked-out admin. Administrators cannot self-register.
- `npm run seed:reference` loads the reference data (countries, cities, airports, attractions) from `backend/src/reference/data`. It can be run again without creating duplicates.

## Authentication and roles
- Roles: guest (no login), `user`, `admin`, `airline_moderator`, `hotel_moderator`. Users register themselves, moderators are created by an admin, and the admin is seeded.
- Log in with `POST /api/auth/login` in Swagger. The tokens are httpOnly cookies (`access_token`, `refresh_token`), so later requests from the same browser are authenticated automatically and no Authorize button is needed.
- Cookies belong to the browser, not the tab. To test two accounts at the same time (for example an admin and a user), use two browsers or an incognito window.
- The access cookie lasts 15 minutes. `POST /api/auth/refresh` renews it, and the session ends after 30 minutes of inactivity. If a request returns 401, log in again.
- Passwords need at least 8 characters with a letter and a digit. Five failed logins in a row lock the account for 15 minutes.
- After an admin password reset or moderator creation the account has `mustChangePassword`: every endpoint except `/api/auth/me`, `/api/auth/change-password` and logout returns 403 "Password change required" until the password is changed.
- Routes are protected by default. Guest routes carry `@Public()`, role-restricted routes carry `@Roles(...)`, and ownership checks use the helpers in `backend/src/auth/ownership.ts`.

## Branches and commits
- Long-lived branches: `main` (stable milestones) and `develop` (integration).
- Feature branches come from the latest `develop`: `feature/<REQ-ID>-description`, for example `feature/ACC-01-user-registration`. Also `fix/...`, `refactor/...`, `docs/...`.
- Commit style: `feat(auth): implement registration`, `fix(hotels): prevent double booking`.
- **PRs go to `develop`, never `main`.** Reference requirement IDs in the PR. The team leader reviews.
- Never commit `.env` or secrets.

## Module owners
| Member | Area |
|---|---|
| M1 | Repo, skeleton, auth, users, guards, seeded admin |
| M2 | Airlines, flight management, reference data seeding |
| M3 | Flight search and booking |
| M4 | Hotel management, moderator creation, provider deactivation |
| M5 | Hotel search, booking, reviews |
| M6 | Payments, policies, refunds, hold-expiry job |
| M7 | Itineraries, budgets, exchange rates |
| M8 | Blog, reports, audit log, notifications, uploads |

## How to test my module

### Member 1: Auth, Users and Admin accounts
**Requirements:** ACC-01, ACC-04, ACC-05, ACC-06, ACC-07a, ACC-08, ACC-09, ACC-11, ACC-12, ACC-14, ACC-15 (moderator suspend/reactivate), ACC-16, ACC-18, ACC-19

**Swagger Test Flow (`/api/docs`):**
1. **Register (`POST /api/auth/register`)** (Public): always creates a `user`. A duplicate email returns 409; a weak password or missing consent returns 400.
2. **Login (`POST /api/auth/login`)** (Public): sets the cookies. Five wrong passwords lock the account for 15 minutes (429); a suspended account gets 403 only with the correct password.
3. **Session (`POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`)**: refresh slides the 30-minute window; logout revokes this session and clears the cookies; `/auth/me` returns the current user.
4. **Change password (`PATCH /api/auth/change-password`)**: needs the current password; the new one must follow the rules and differ from it. Other sessions are logged out.
5. **My profile (`GET` and `PATCH /api/users/me`)**: only name, phone and preferred currency can be edited; the currency must be one used by the seeded countries.
6. **Deactivate account (`DELETE /api/users/me`)**: needs the current password in the body; blocked with 409 while the user has upcoming Confirmed bookings. Only the `user` role can do this.
7. **Admin accounts (`GET /api/admin/accounts`)**: paginated, with `search`, `role` and `status` filters.
8. **Suspend / reactivate (`PATCH /api/admin/accounts/{id}/suspend` and `/reactivate`)**: for users and moderators; suspending ends their sessions; admin accounts cannot be suspended.
9. **Reset password (`POST /api/admin/users/{id}/reset-password`)**: the admin sends a temporary password or lets the system generate one (returned once); the account must change it at the next login.
10. All `/api/admin/*` routes return 403 for a non-admin.

### Member 3: Flight Search and Booking (Ziad Islam)
**Requirements:** FLT-11, FLT-12, FLT-15, FLT-17, FLT-19, FLT-21, FLT-22, FLT-23, FLT-25, FLT-26, FLT-27, FLT-28

**Swagger Test Flow (`/api/docs`):**
1. **Flight Search (`GET /api/flights/search`)** (Public):
   - One-way search: `departureAirport: CAI`, `arrivalAirport: LHR`, `departureDate: 2026-12-01`, `adults: 1`.
   - Round-trip search: Add `returnDate: 2026-12-10` to receive both outbound and return segments.
   - Filter & sort: Provide `cabinClass`, `minPrice`, `maxPrice`, `sortBy` (price, duration, departureTime), and `sortOrder`.
   - Route validation: Entering an unknown airport code returns `400 Bad Request` per FLT-02.
2. **Flight Details (`GET /api/flights/{id}`)** (Public):
   - Returns airline, airports, duration, local times, each cabin's remaining seats/pricing/baggage allowance, and cancellation policy (FLT-17).
3. **Booking Summary (`POST /api/flight-bookings`)**:
   - Provide `flightId`, `cabinClass`, and `passengers` list with names, DOBs, passport numbers, and extra bags (FLT-19, FLT-21).
   - Validates passenger constraints: at least 1 adult, infants $\le$ adults, DOB matching passenger type.
4. **Hold Seats (`POST /api/flight-bookings/hold`)**:
   - Atomically decrements available cabin seats on the flight and creates a booking in `Pending Payment` with a 10-minute hold expiry (FLT-22).
5. **My Bookings (`GET /api/flight-bookings`)**:
   - Lists authenticated user's flight bookings, filterable by `category` (upcoming, past, cancelled) with ownership checks (FLT-25, ACC-11).
   - Details: `GET /api/flight-bookings/{id}`.
6. **Cancel Booking (`POST /api/flight-bookings/{id}/cancel`)**:
   - For a `Confirmed` booking before departure, calculates refund percentage from the airline's cancellation policy tiers, marks status `Cancelled`, and restores seats to inventory (FLT-26, PAY-03).
7. **E-Ticket (`GET /api/flight-bookings/{id}/e-ticket`)**:
   - Returns e-ticket data for confirmed bookings (FLT-23).
8. **Optional Features**:
   - `PATCH /api/flight-bookings/{id}/change-flight` (FLT-27).
   - `PATCH /api/flight-bookings/{id}/seat` (FLT-28).
