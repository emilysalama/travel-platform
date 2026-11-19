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
_Each member adds a short section here (endpoints, order to call them in Swagger, test data)._

## Member 8: Blog post creation (BLG-01)

- `POST /api/blog/posts` requires the access cookie and a JSON body with `title` and `body`.
- `status` may be `Draft` or `Published`; omitted status defaults to `Draft`.
- Optional `tags` are limited to 5 values of 30 characters each. Optional `images` must be uploaded post-image URLs and are limited to 5.
- The request author is taken from the authenticated request context, never from the submitted JSON.
## Member 8: Public blog browsing (BLG-02)

- `GET /api/blog/posts?page=1&tag=travel` lists published posts, newest first, with the shared page size of 10. The tag filter is optional.
- `GET /api/blog/posts/:id` returns a published post with its author, date, tags, images, like count, and comments ordered oldest first.
- Drafts are not returned by either public endpoint.
## Member 8: My posts and post management (BLG-03, BLG-04)

- `GET /api/blog/my-posts?page=1` lists the authenticated user's posts, including drafts, with like and comment counts.
- `PATCH /api/blog/posts/:id` lets the author update provided post fields (title, body, status, tags, images).
- `DELETE /api/blog/posts/:id` deletes the author's post and its comments. Other users' posts return not found.
## Member 8: Comment on blog posts (BLG-05)

- `POST /api/blog/posts/:id/comments` adds a comment to a published post for the authenticated user.
- The JSON body is `{ "body": "..." }`; whitespace-only comments and comments longer than 500 characters are rejected.
- Comments appear oldest first in `GET /api/blog/posts/:id`.
## Member 8: Like and unlike blog posts (BLG-06)

- `POST /api/blog/posts/:id/like` likes a published post for the authenticated user. Repeating the request does not add a duplicate like.
- `DELETE /api/blog/posts/:id/like` removes the authenticated user's like; repeating it leaves the count unchanged.
- Both responses include the resulting `likeCount`; the public post detail also shows the current count.
## Member 8: Manage your comments (BLG-07)

- `PATCH /api/blog/comments/:id` updates the authenticated user's comment using `{ "body": "..." }`.
- `DELETE /api/blog/comments/:id` deletes the authenticated user's comment. A comment owned by another user is reported as not found.
- Edited comment text follows the same 1–500 non-whitespace character validation as a new comment.
## Member 8: Add and search tags (BLG-08)

- Posts support up to five tags, each no longer than 30 characters. Authors can update tags using `PATCH /api/blog/posts/:id`.
- `GET /api/blog/posts?tag=...` returns published posts matching the selected tag.
## Member 8: Search blog posts (BLG-09)

- `GET /api/blog/posts?keyword=...` searches published posts by title, tag, or author name and returns title, author, date, tags, and a 200-character excerpt.
- Search results are ranked by likes plus comments, then newest first. No matches return an empty `data` list with pagination metadata.
- The optional `tag` filter can be combined with `keyword`; without a keyword, the list remains newest first.
## Member 8: Attach and remove post images (BLG-10)

- First call `POST /api/uploads/images` with `context=post` and up to five JPG/PNG images (5 MB max each).
- Use the returned URLs in `POST /api/blog/posts` when creating a post, or send the full `images` array to `PATCH /api/blog/posts/:id` to attach or remove images from your own post.
- The blog API checks that image URLs point to stored upload files and enforces the five-image post limit. Removed files are deleted when no other blog post references them.
## Member 8: Image uploads (GEN-08)

- `POST /api/uploads/images` accepts multipart fields `context` (`post`, `activity`, `hotel`, or `airline-logo`) and one or more `images` files.
- JPG and PNG files are accepted, up to 5 MB each. Post, activity, and hotel upload batches allow up to five images; an airline-logo batch allows one.
- The response contains a URL for each stored image. `GET /api/uploads/images/:filename` serves that image.
- Files are stored under `backend/uploads` by default. Set `UPLOADS_DIR` to use another server-side directory.
- When attaching a stored image to an existing record, the owning module must call `assertCanAttachImages` with the current and incoming image counts. Remove unneeded files through `UploadsService.removeImage` after the owning module verifies access.
## Member 8: Public author page (BLG-12)

- `GET /api/blog/authors/:id?page=1` returns the author's public name, join date, and paginated published posts.
- The public response excludes email, phone, and other private user fields. `publicItineraries` is an empty list until M7's ITN-20 schema is available to query.
## Member 8: In-app notifications (GEN-01)

- `GET /api/notifications?page=1` lists the authenticated user's notifications, newest first.
- `GET /api/notifications/unread-count` returns `{ "count": n }`.
- `PATCH /api/notifications/:id/read` marks one of that user's notifications as read.
- Flight and hotel payment confirmations, flight-booking cancellations, refunds, and account suspensions now create in-app notifications. Flight schedule changes, hotel cancellation, and provider suspension notifications still need their owning modules.
- Other feature modules can use `NotificationsService.createForUser` or `createForUsers` for additional events.
## Member 8: Admin audit log (GEN-07)

- `GET /api/audit?page=1` lists admin audit entries, newest first. Optional `action` and `targetType` filters are available.
- `GET /api/audit/:id` returns one audit entry. Both endpoints require the admin role.
- Account suspend/reactivate actions are audited. Provider actions and account deletions still need their owning modules to call `AuditService.recordAdminAction`; the audit module exports the service for those modules.
## Member 8: Report content (GEN-09)

- `POST /api/reports` lets an authenticated user report a post, comment, review, or itinerary with a reason.
- The same user can report a given item only once. A duplicate report returns `409 Conflict`; new reports start open for admin review.
- Post, comment, and review IDs are checked against visible records. Itinerary reporting is disabled until M7's itinerary module is available.

## Member 8: Resolve reports and moderate content (GEN-10)

- `GET /api/reports/admin/open?page=1` lists open reports, newest first. Admin access is required.
- `PATCH /api/reports/admin/:id/resolve` accepts `{ "action": "dismiss" | "hide" | "delete" }`. Hiding a post/comment removes it from public blog results; its author and admins can still view it. Deleting a post also deletes its comments and removes its now-unreferenced images.
- Admins can moderate posts/comments/reviews without a report using `PATCH /api/reports/admin/content/:targetType/:targetId` with `{ "action": "hide" | "delete" }`.
- Report resolution and direct hide/delete actions are recorded in the audit log. Review moderation is wired to M5's schema; M5 still needs to filter hidden reviews so they are visible only to their author and admins. Itinerary moderation awaits M7's schema and service; those reports remain open if resolution is attempted before integration.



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

### Member 2: Reference data seeding (GEN-12)

- The existing `npm.cmd run seed:reference` script reads CSVs from `backend/src/reference/data`, validates required columns and references, and uses upserts.
- The supplied project CSVs contain placeholder datasets. Official full country, city, airport and attraction datasets are not currently verified; do not run the seed against the shared database or claim full coverage until official inputs are approved.
- Test parser and validation behavior with `npm.cmd test -- --runInBand --runTestsByPath src/scripts/seed-reference.spec.ts`; never run the seed command for unit testing.
### Member 2: Flight bookings and passenger export (FLT-29)

- An owning airline moderator lists bookings with `GET /api/flights/{id}/bookings?page=1` and downloads CSV with `GET /api/flights/{id}/bookings/export`.
- Responses include booking status/passenger information and remaining seats by cabin. Both routes require the access cookie and enforce airline ownership.
- Run focused tests with `npm.cmd test -- --runInBand --runTestsByPath src/flights/flight-airline-bookings.service.spec.ts src/flights/flights.controller.spec.ts`.
### Member 2: Provider flight cancellation (FLT-06)

- An owning airline moderator cancels a Scheduled flight with `PATCH /api/flights/{id}/cancel`. Confirmed bookings are cancelled and processed through the shared provider refund integration; pending holds are released.
- The cancellation response reports processed bookings and failed refunds. Repeating cancellation does not repeat side effects.
- The cancellation transaction changes flight status, cancels affected bookings, and releases their inventory. M3's existing atomic, Scheduled-only seat-hold path is unchanged.
- Confirmed bookings use the shared `PaymentsService.issueRefund` contract with flight booking type, booking/user IDs, total amount, departure event date, flight cancellation tiers, and `isProviderCancellation: true`. M6's provider-cancellation path forces a 100% refund. Refund status is recorded on each cancelled booking; this flow adds no retry queue, endpoint, or custom Stripe idempotency key.
- Each affected passenger receives a `booking_cancelled` notification through the shared `NotificationsService.createForUser`; refund notifications remain owned by PaymentsService.
- Run focused tests with `npm.cmd test -- --runInBand --runTestsByPath src/flights/flight-cancellation.service.spec.ts src/flights/flights.controller.spec.ts`. Tests mock PaymentsService and notifications; they do not call a live payment provider.
### Member 2: Scheduled flight editing (FLT-05)

- An airline moderator edits an owned Scheduled flight with `PATCH /api/flights/{id}/schedule`. Airport-local date-times are converted using each airport IANA timezone.
- Airport changes are rejected once any booking exists. Cabin capacity changes preserve reserved seats; time changes send deduplicated `flight_schedule_changed` notifications through `NotificationsService.createForUser` to Confirmed passengers.
- Run focused tests with `npm.cmd test -- --runInBand --runTestsByPath src/flights/flight-schedule.service.spec.ts src/flights/flights.controller.spec.ts src/flights/dto/update-scheduled-flight.dto.spec.ts`.
### Member 2: Airline profiles (FLT-01)

- In Swagger, an admin creates an airline with `POST /api/airlines`. An airline moderator edits only their assigned profile with `PATCH /api/airlines/me`.
- Upload a logo with `PATCH /api/airlines/me/logo` using multipart field `image`. The route requires an airline moderator and derives the airline from the authenticated user's `providerId`; it uses `UploadsService.saveImages(AIRLINE_LOGO, files)`, which enforces JPG/PNG, the 5 MB limit, and one image per logo upload. The shared upload service does not record uploader/provider metadata, so uploader ownership metadata is not verified. Logo URLs cannot be supplied through the profile DTO.
- `GET /api/airlines/{id}` is public and returns the public profile fields. Protected operations use the access cookie.
- Run airline and logo-upload tests with `npm.cmd test -- --runInBand --runTestsByPath src/airlines/airlines.service.spec.ts src/airlines/airlines.controller.spec.ts src/airlines/dto/airline.dto.spec.ts src/uploads/uploads.controller.spec.ts src/uploads/uploads.service.spec.ts`.

### Member 4: Hotel Management and Provider Administration (Mariam Ahmed)

**Requirements:** HTL-01, HTL-03, HTL-04, HTL-09, HTL-10, ACC-13, ACC-15

**Swagger Test Flow (`http://localhost:3000/api/docs`):**

1. **Admin Login**
   - Start the backend using `npm run start:dev`.
   - Log in through `POST /api/auth/login` using the seeded administrator credentials from `.env`.
   - Authentication uses HTTP-only cookies, so no manual token entry is required.

2. **Hotel Management (HTL)**
   - Use the Hotel endpoints in Swagger to create and manage hotel profiles, rooms, availability, and policies.
   - Verify hotel information, room occupancy, pricing, check-in/check-out times, and cancellation policies.
   - Test invalid room details, duplicate room names, and unauthorized access.
   - Hotel moderators should only manage their assigned hotels.

3. **Create Provider Moderator (ACC-13)**
   - Log in as Admin and call `POST /api/admin/moderators`.
   - Example request:
     ```json
     {
       "name": "Test Hotel Moderator",
       "email": "hotelmoderator@example.com",
       "providerType": "hotel",
       "providerId": "<existing-hotel-id>"
     }
     ```
   - For an airline moderator, use `providerType: "airline"` and an existing Airline ID.
   - Expected: `201 Created`, returning moderator details and a temporary password.
   - The moderator must change their temporary password before using protected functionality.
   - Duplicate email returns 409; invalid provider ID returns 400; nonexistent provider returns 404; inactive provider returns 409.

4. **Deactivate Hotel Provider (ACC-15)**
   - Call `PATCH /api/admin/providers/hotel/{id}/deactivate` using an active Hotel ID.
   - Expected: `200 OK`, `isActive: false`.
   - New hotel reservations should be blocked, while existing reservations remain preserved.
   - Repeating the request returns 409.

5. **Reactivate Hotel Provider (ACC-15)**
   - Call `PATCH /api/admin/providers/hotel/{id}/reactivate`.
   - Expected: `200 OK`, `isActive: true`.
   - Repeating the request returns 409.

6. **Deactivate Airline Provider (ACC-15)**
   - Call `PATCH /api/admin/providers/airline/{id}/deactivate` using an active Airline ID.
   - Expected: `200 OK`, `isActive: false`.
   - New flights and bookings should be blocked by the integrated Flight modules.
   - Existing Confirmed bookings remain valid and are not automatically cancelled or refunded.
   - Repeating the request returns 409.

7. **Reactivate Airline Provider (ACC-15)**
   - Call `PATCH /api/admin/providers/airline/{id}/reactivate`.
   - Expected: `200 OK`, `isActive: true`.
   - Repeating the request returns 409.

8. **Verify Audit Logs and Notifications (ACC-15)**
   - After deactivation/reactivation, call `GET /api/audit` while logged in as Admin.
   - Verify `provider_deactivated` or `provider_reactivated`, the correct provider ID, and administrator.
   - Log in as an affected moderator and call `GET /api/notifications`.
   - Confirm that an in-app provider status notification appears.
   - Log in as a customer with an existing Confirmed booking and check notifications.
   - Airline deactivation notifications state that existing Confirmed bookings remain valid.

9. **Authorization and Error Handling**
   - Unauthenticated requests return `401 Unauthorized`.
   - Non-admin requests to provider status routes return `403 Forbidden`.
   - Invalid provider IDs return `400 Bad Request`.
   - Nonexistent providers return `404 Not Found`.
   - Duplicate status changes return `409 Conflict`.

10. **Automated Tests**
    - From the `backend` directory, run:
      ```powershell
      npx jest src/admin --runInBand
      npm run build
      npx jest --runInBand
      ```
    - Latest local results: 66 Admin tests passed, 441 backend tests passed across 45 suites, and build successful.


### Member 6: Payments, Policies, Refunds & Admin Bookings (Abdelrahman)
**Requirements:** PAY-01, PAY-02, PAY-03, PAY-04, ACC-17, FLT-22, HTL-18

**Stripe Setup:**
1. Set `STRIPE_SECRET_KEY=sk_test_...` and `STRIPE_WEBHOOK_SECRET=whsec_...` in `backend/.env` (Test / Sandbox mode).
2. In a separate terminal, forward webhooks locally:

    stripe listen --events payment_intent.succeeded,payment_intent.payment_failed,payment_intent.canceled,charge.refund.updated --forward-to localhost:3000/api/payments/webhook

**Swagger Test Flow (`/api/docs`):**
1. **Policies (`PAY-02`):** Create a booking hold (`POST /api/flight-bookings/hold` or `POST /api/hotel-bookings`), then call `GET /api/bookings/{type}/{id}/policies` (`type` = `flight` or `hotel`). Calling `POST /api/payments` before acceptance returns `400`.
2. **Accept Policies (`PAY-02`):** Call `POST /api/bookings/{type}/{id}/accept-policies` with `{ "accepted": true }` (records `acceptedAt`).
3. **Create / Retry Payment (`PAY-01`, `PAY-04`):** Call `POST /api/payments` with `{ "bookingType": "flight" | "hotel", "bookingId": "<id>" }` to create a Stripe `PaymentIntent` in `USD` (no raw card data or `clientSecret` persisted). Use `POST /api/payments/{id}/retry` to retry before hold expiry, and `GET /api/payments/{id}` to inspect status.
4. **Confirm via Stripe CLI & Webhook (`PAY-01`, `GEN-01`):** Run `stripe payment_intents confirm <pi_...> --payment-method=pm_card_visa`, verify `stripe listen` logs `200` on `POST /api/payments/webhook`, `GET /api/payments/{id}` becomes `succeeded`, the booking becomes `Confirmed`, and `GET /api/notifications` shows `booking_confirmed`.
5. **Refunds (`PAY-03`):** Cancel a `Confirmed` flight booking via `POST /api/flight-bookings/{id}/cancel`, then check `GET /api/refunds/{id}` (`Pending` / `Refunded` / `Failed`) and `GET /api/notifications` (`refund`).
6. **Hold Expiry Job (`FLT-22`, `HTL-18`):** Unpaid `Pending Payment` holds expire after 10 minutes via `HoldExpiryService` (restoring flight seats and cancelling unpaid Stripe PaymentIntents).
7. **Admin Booking Inspection (`ACC-17`):** Log in as Admin and call `GET /api/admin/bookings` (`type`, `status`, `from`, `to`, `page`).
8. **Unit tests:** `npm test -- src/payments`.
