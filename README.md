# Travel Planning and Booking Platform (GIU Software Project I, Winter 2026)

NestJS + MongoDB Atlas backend (Milestone 1), evaluated through Swagger UI.

## Setup

1. Clone the repo and check out `develop`.
2. `cd backend && npm ci` (always install from the committed lockfile).
3. Copy `.env.example` to `backend/.env` and fill in the values. Get `MONGODB_URI` from the team leader privately.
4. `npm run start:dev`

Swagger UI: http://localhost:3000/api/docs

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
