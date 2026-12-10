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

- Log in through Swagger, then call `POST /api/uploads/images` with multipart fields `context` (`post`, `activity`, `hotel`, or `airline-logo`) and `images` file(s). Expect `201` with `files`, each containing `filename`, `url`, `mimeType`, and `size`.
- Only JPG and PNG file contents are accepted, up to 5 MB each. Post, activity, and hotel contexts allow up to five images; `airline-logo` allows one. Invalid type, size, or count should return `400`.
- Open a returned URL at `GET /api/uploads/images/:filename`; this retrieval route is public and should return `200` with image content. An unknown filename returns `404`.
- Files are stored under `backend/uploads` by default. Set `UPLOADS_DIR` to use another server-side directory.
- When attaching a stored image to an existing record, the owning module must call `assertCanAttachImages` with the current and incoming image counts. Remove unneeded files through `UploadsService.removeImage` after the owning module verifies access.
- Airline logo upload is integrated through M2's airline moderator route. For a hotel, upload with `context=hotel`, then use the assigned moderator's `PATCH /api/hotels/:id` request with the full `photos` array; uploaded URLs are checked against stored files. Activity image attachment remains with M7. The shared upload service does not store uploader/provider ownership metadata.
## Member 8: Public author page (BLG-12)

- `GET /api/blog/authors/:id?page=1` returns the author's public name, join date, and paginated published posts.
- The public response excludes email, phone, and other private user fields. `publicItineraries` contains the author's public, non-hidden itineraries, paginated separately with the shared page size.
## Member 8: In-app notifications (GEN-01)

- Log in as a regular user. `GET /api/notifications?page=1` returns `200` with `{ data, meta }`; `data` contains only that user's notifications. `GET /api/notifications/unread-count` returns `200` with `{ "count": n }`.
- Copy a notification `_id` from `data` and call `PATCH /api/notifications/:id/read` with no body. Expect `200` and `isRead: true`; using another user's notification ID should return `404`. If `data` is empty, trigger a supported event first; there is no notification-create Swagger route.
- Existing notification events include booking confirmations, flight and hotel booking cancellation, refunds, account suspension, hotel and airline provider deactivation/reactivation, and flight schedule changes.
- Other feature modules can use `NotificationsService.createForUser` or `createForUsers` for additional events. Notification database-write failures are logged and do not fail the main action.
## Member 8: Admin audit log (GEN-07)

- As a regular user, call `GET /api/admin/audit-logs?page=1`; expect `403 Forbidden`. As an admin, the same route returns `200` with `{ data, meta }`, newest entries first. Optional `action` and `targetType` filters are supported.
- `GET /api/admin/audit-logs/:id` returns one entry (`200`), or `404` for an unknown ID. To verify a new entry, have an admin suspend a throwaway account, then query `?action=account_suspended&targetType=user`; expect the matching entry in `data`.
- Account suspend/reactivate/password reset, hotel and airline provider activate/deactivate, and report resolution/content moderation are logged. To verify airline actions, deactivate or reactivate a valid airline through `PATCH /api/admin/providers/airline/:id/deactivate` or `PATCH /api/admin/providers/airline/:id/reactivate`, then filter this list with `?action=provider_deactivated&targetType=airline` or `?action=provider_reactivated&targetType=airline`. Audit database-write failures are logged and do not fail the main action.
## Member 8: Report content (GEN-09)

- As a logged-in user, call `POST /api/reports` with `{ "targetType": "post", "targetId": "<visible-content-id>", "reason": "Temporary Swagger test report." }`. Supported `targetType` values are `post`, `comment`, `review`, and `itinerary`. A valid report returns `201` with status `Open`; reporting the same target again from that account returns `409`; an invalid or non-public target returns `404`.
- To test a comment, create one on a published blog post first and report its comment ID. To test an itinerary, create one with `POST /api/itineraries` and `"isPublic": true`, then report the returned ID. To test a review report, create a review through the hotel review endpoints after completing an eligible stay, or use an existing visible review ID.

## Member 8: Resolve reports and moderate content (GEN-10)

- As a regular user, `GET /api/reports/admin/open?page=1` should return `403`. As an admin, it returns `200` with paginated open reports.
- `PATCH /api/reports/admin/:id/resolve` accepts `{ "action": "dismiss" }`, `{ "action": "hide" }`, or `{ "action": "delete" }` and returns `200` for an open report. Hiding a blog post/comment should make it unavailable in public blog results; deleting a post also deletes its comments and removes unreferenced uploaded images.
- Admins can moderate content without a report through `PATCH /api/reports/admin/content/:targetType/:targetId` with `{ "action": "hide" }` or `{ "action": "delete" }`. Actions on posts, comments, reviews, and itineraries are recorded in the audit log.
- Review reports and moderation use M5's review model; hidden reviews are excluded from public hotel review results and hotel rating summaries. Itinerary reports and moderation use M7's itinerary model; public search is `GET /api/itineraries/public/search`, and public detail is `GET /api/itineraries/public/:id`. After hiding either type, confirm it no longer appears publicly; a hidden or otherwise unavailable itinerary detail returns `404`.



**Frontend Test Flow (`http://localhost:3001`)**

- Use the team's designated backend during coordinated testing. For local testing, pull `develop`, install the locked dependencies, restart the configured backend on port 3000, and run the frontend on port 3001. Use the demo backend for images needed in the demo.
- Use a signed-out browser session, two regular test accounts, and an admin. Use disposable records for moderation and deletion on the shared database.

1. **Create and manage posts (BLG-01/03/04/08/10, GEN-08).** In My Posts, create a draft with a title, body, tags, and a JPG or PNG. Reopen it and check that its fields and image persist. Check that a guest is sent to sign in and a second account cannot open the edit route. Publish the draft, edit it, remove an image, and reload. Check blank required fields, five tags of up to 30 characters each, the 5 MB image limit, unsupported files, remaining image slots, and canceling before confirming deletion of a disposable post.
2. **Browse and search (BLG-02/08/09).** As a guest, open `/blog`, search by title, tag, and author, and check excerpts and backend ranking. Combine a clickable tag with a keyword and check that pagination preserves the filters. Open a result, then verify an unknown ID and a draft are unavailable publicly.
3. **Open an author profile (BLG-12).** Follow the author link and verify the name, join date, published posts, and public itinerary cards, including multiple countries. Check that drafts and private itineraries are excluded and try the archive links when there are enough records.
4. **Like and comment (BLG-05/06/07).** Like a post, reload to verify the viewer's state, and unlike it. Check a second account's independent state. Submit a comment, verify blank input and the 500-character limit, and edit and delete your own comment. Confirm the second account has no edit or delete controls for it.
5. **Report content (GEN-09).** Report a test post and comment as a second account, then retry after a reload and check duplicate feedback (HTTP 409). As a guest, click Report, sign in, and check that the same dialog opens again. Use the public itinerary integration to create a test report as well.
6. **Resolve reports last (GEN-10).** As an admin, open `/admin/reports`, inspect the target and reason, and verify pagination when enough reports exist. Dismiss one test report, hide another reported item, and delete a separate disposable item. Check that resolved reports leave the queue and that direct moderation works by content type and ID. Verify public and owner visibility after hiding and that a regular account cannot access the queue.
7. **Follow-up checks (PR #140).** Once the follow-up is available, check that View content opens reported posts and itineraries, the author has no Report button on their own post, and Write a post returns guests to the editor after sign-in. After editing, hiding, or deleting a test post, reopen its public URL immediately and check that the update or removal is visible.
8. **Integration and theme checks (GEN-08/09/10/17).** With Arwa's editor, upload an activity image, attach it, and reload to confirm it persists. Check the blog and report flows in both light and dark mode. Record outcomes separately from these expected results.

**Rendering and SEO (PDF section 9)**

| Route | Rendering choice and reason | SEO metadata |
| --- | --- | --- |
| `/blog` | Dynamic SSR because search, filters, and pagination come from the current URL. | Travel blog title and search description. |
| `/blog/[id]` | ISR with 60-second revalidation for public post content. Likes, comments, and reporting use client components. PR #140 adds on-demand refresh after post edits and moderation. | Post title and a body excerpt up to 160 characters. |
| `/blog/authors/[id]` | ISR with 60-second revalidation for the public profile, posts, and itineraries. | Author name and an author-specific description. |
| `/blog/authors/[id]/page/[number]` | ISR with 60-second revalidation for each public archive page. | Author name and description, with `noindex, follow`. |
| `/blog/mine` | Dynamic SSR because the list belongs to the signed-in author. | My posts title. PR #140 adds `noindex`. |
| `/blog/new` | Dynamic SSR for the sign-in check, with a client editor for form and upload interactions. | New blog post title. PR #140 adds `noindex`. |
| `/blog/[id]/edit` | Dynamic SSR to load the owner's post, with a client editor for form and upload interactions. | Edit blog post title. PR #140 adds `noindex`. |
| `/admin/reports` | Dynamic SSR for the current admin-only queue, with client controls for moderation. | Reports title. |
| `/hotels` | Dynamic SSR because the search results come from the current URL query (destination, dates, guests, filters, sort and page). | Find hotels title and search description. |
| `/hotels/[id]` | Dynamic SSR because the available rooms depend on the dates in the URL. Public, so guests can open it. | Hotel name as the title and a description of up to 160 characters, with a fallback title when the hotel cannot be loaded. |
| `/hotels/[id]/book` | Dynamic SSR because it checks the session and loads the chosen rooms. A client form handles the guests and the hold. | Book your stay title with `noindex`. |
| `/bookings/hotels` | Dynamic SSR (`force-dynamic`) because the list belongs to the signed-in user. | My hotel reservations title. |
| `/bookings/hotels/[id]` | Dynamic SSR (`force-dynamic`) because it shows one private reservation and its cancel and refund state. A client component handles the cancel dialog. | Hotel reservation title. |
| `/itineraries/[id]/hotels` | Dynamic SSR (`force-dynamic`) because it is a private itinerary page that reads the owner's stays. | Itinerary hotels title. |
### Member 1: Auth, Users and Admin accounts
**Requirements:** ACC-01, ACC-04, ACC-05, ACC-06, ACC-07a, ACC-08, ACC-09, ACC-11, ACC-12, ACC-14, ACC-15 (moderator suspend/reactivate; deactivated providers hidden from search and booking), ACC-16, ACC-18, ACC-19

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
11. **Guest access**: with no cookie, every route returns 401 except the public ones: register, login, logout, the Stripe webhook, airports, airline profiles, uploaded images, flight and hotel search and details, hotel rooms, policies and reviews, public itineraries, and blog posts and author pages.
12. **Moderator ownership (ACC-11)**: a moderator of a different airline gets 403 on `PATCH /api/flights/{id}/cabins`, `/cancellation-policy`, `/baggage-policy`, `/schedule`, `/cancel` and on `GET /api/flights/{id}/bookings` and `/bookings/export`, and the flight is unchanged; the owning moderator gets 200. Hotel moderator routes behave the same way for another hotel.
13. **Provider deactivation (ACC-15)**: as admin, `PATCH /api/admin/providers/{airline|hotel}/{id}/deactivate`. The airline's flights or the hotel disappear from `GET /api/flights/search` and `GET /api/hotels/search`; `POST /api/flight-bookings/hold` returns 400 "This airline is currently deactivated and cannot be booked" and `POST /api/hotel-bookings` returns 404 "Hotel not found or not available for booking". Existing Confirmed bookings stay valid. `/reactivate` makes the provider searchable again.

### Member 3: Flight Search and Booking (Ziad Islam)
**Requirements:** FLT-11, FLT-12, FLT-15, FLT-17, FLT-19, FLT-21, FLT-22, FLT-23, FLT-25, FLT-26, FLT-27, FLT-28

**Swagger Test Flow (`/api/docs`):**
1. **Flight Search (`GET /api/flights/search`)** (Public):
   - One-way search: `departureAirport: CAI`, `arrivalAirport: LHR`, `departureDate: 2027-01-15`, `adults: 1`.
   - Round-trip search: Add `returnDate: 2027-01-22` to receive both outbound and return segments.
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

**Frontend Test Flow (`http://localhost:3001`):**
1. **Flight Search (`/flights`)** (Public, Dynamic SSR):
   - Search one-way or round-trip flights (or navigate from home page with `?from=CAI&to=LHR&date=2027-01-15&passengers=1`).
   - Test price filter (`minPrice > maxPrice` shows validation error), cabin filter, sorting (`price`, `duration`, `departureTime`), pagination, and empty state (`FLT-11`, `FLT-12`, `FLT-15`).
   - Cabins with fewer available seats than the selected party (adults + children) are disabled, so an unbookable cabin cannot be selected.
2. **Flight Details (`/flights/[id]`)** (Public, Dynamic SSR):
   - Verify airline, flight number, local departure/arrival times (`GEN-06`), cabin availability, free/extra baggage rules, and cancellation refund tiers (`FLT-17`).
3. **Passenger Form, Summary & Hold (`/flights/book`)** (Registered User):
   - Enter passenger details (validates adult 12+, child 2–11, infant <2 DOBs, and extra bag weights) (`FLT-19`).
   - Review server-computed summary (`FLT-21`), then click **Hold seats & proceed to payment** to create a 10-minute hold (`FLT-22`) and redirect to `/checkout/flight/[id]`.
4. **My Flight Bookings (`/bookings/flights` & `/bookings/flights/[id]`)** (Registered User):
   - Switch between **Upcoming**, **Past**, and **Cancelled** tabs (`FLT-25`).
   - Open a confirmed booking to view/print its e-ticket as a PDF (`/bookings/flights/[id]/e-ticket`, `FLT-23`) or cancel with refund preview confirmation (`FLT-26`). Booking and e-ticket flight times are shown in each airport's local time zone (`GEN-06`).
5. **Itinerary Flight Search (`/itineraries/[id]/flights`)** (Registered User):
   - Search one-way or round-trip flights from a chosen origin airport to the itinerary's first city with dates defaulted to the itinerary start/end dates, and view city-to-city legs (`ITN-26`).

**Rendering and SEO (PDF section 9)**

| Route | Rendering | Reason | SEO metadata |
| --- | --- | --- | --- |
| `/flights` | Dynamic SSR + Client Components | Search results, filters, sorting, pagination, and seat availability depend on the current URL query params and live inventory; search form and round-trip selection are client components. | Static `metadata` ("Search Flights" title and search description). |
| `/flights/[id]` | Dynamic SSR | Cabin seat counts and flight status change in real time. | Dynamic `generateMetadata` (airline, flight number, route, and flight details description). |
| `/flights/book` | Dynamic SSR + Client Component | Protected user route (`requireUser`) that loads live flight data on the server, with a client form (`FlightBookingFlow`) for passenger validation, summary, and 10-minute seat hold. | Static `metadata` ("Book Flight" title). |
| `/bookings/flights` | Dynamic SSR | Authenticated user-specific booking list grouped into Upcoming, Past, and Cancelled tabs with live status. | Static `metadata` ("My Flight Bookings" title). |
| `/bookings/flights/[id]` | Dynamic SSR + Client Component | Owner-only booking details with live `HoldCountdown` and `RefundPreviewDialog` cancellation controls. | Static `metadata` ("Flight Booking Details" title). |
| `/bookings/flights/[id]/e-ticket` | Dynamic SSR + Client Component | Owner-only confirmed e-ticket showing airport local times with a client print/PDF button. | Static `metadata` ("E-Ticket" title). |
| `/itineraries/[id]/flights` | Dynamic SSR + Client Component | Owner-only itinerary context (dates and city legs) loaded on the server, with a client search component (`ItineraryFlights`) reusing `FlightResults`. | Static `metadata` ("Itinerary Flights" title). |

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

### Member 2: Frontend Test Flow (`http://localhost:3001`)

**Requirements:** FLT-01, FLT-02, FLT-03, FLT-04, FLT-05, FLT-06, FLT-08, FLT-09, FLT-29, FLT-30, GEN-06, GEN-08, GEN-12

**Setup:** start the backend (`cd backend` → `npm run start:dev`) and the frontend in a second terminal (`cd frontend` → `npm run dev`).

**Test users:** the seeded admin (credentials in `backend/.env`). Airline moderators are created by the admin: create two airlines in step 1, then create one moderator for each at `/admin/moderators/new` (Member 4). On first login a moderator must change the temporary password (`ACC-13`). Moderator and admin pages need login; other roles are redirected.

1. **Create an airline (`/admin/airlines/new`)** (Admin, Dynamic SSR) (`FLT-01`):
   - Submitting empty shows errors on name and code. A code that is already used shows the backend "code in use" error.
   - Create e.g. "Test Air" / `TA`: success, with a link to create its moderator.
2. **Airline profile (`/dashboard/airline/profile`)** (Airline Moderator, Dynamic SSR) (`FLT-01`, `GEN-08`):
   - Edit the name or code and save; another airline's code is rejected.
   - Upload a JPG or PNG logo under 5 MB: it is shown on the page. A GIF or a file over 5 MB shows a clear error and nothing is uploaded.
3. **Create a flight (`/dashboard/airline/flights/new`)** (Airline Moderator) (`FLT-02`, `FLT-03`, `GEN-06`):
   - The airport pickers are searchable (code, name, city or country) and only list seeded airports (`GEN-12`).
   - Times are entered in each airport's local time; the hint under each field shows the airport's UTC offset.
   - Same departure and arrival airport, an arrival not after departure (compared in UTC) and a departure in the past each show a field error. Reusing a flight number on the same date shows the backend error.
   - Create a valid flight (e.g. `TA100`, CAI → LHR, next week): you land on its manage page.
4. **Flights list (`/dashboard/airline/flights`)** (Airline Moderator, Dynamic SSR) (`FLT-30`, `GEN-05`, `GEN-06`):
   - Scheduled / Departed / Cancelled filters; times in each airport's local time with the UTC offset; status badge per row.
   - **Edit** only on Scheduled flights, **Manage** on every row. Each filter has its own empty state; more than 10 flights shows the pagination bar.
5. **Manage a flight (`/dashboard/airline/flights/[id]`)** (Airline Moderator, own airline only):
   - **Cabins** (`FLT-04`): add Economy and Business with seats, price, free bags and max kg per bag. A duplicate class, 0 seats or a 0 price is rejected.
   - **Edit schedule** (`FLT-05`): change the times and save. Seats cannot go below booked + held; once the flight has a booking the airports are locked.
   - **Policies**: baggage (`FLT-08`) price per extra bag (> 0) and max extra bags (≥ 0); cancellation tiers (`FLT-09`) e.g. 30 days → 100%, 7 days → 50%. A duplicate threshold or a refund over 100% is rejected.
   - **Bookings** (`FLT-29`): book the flight as a registered user (Member 3 search → checkout), then see the reference, passengers, cabin, seats, status and seats left per cabin. **Export CSV** downloads the passenger list.
   - **Cancel flight** (`FLT-06`): a confirm dialog opens; Cancel keeps the flight. Confirm marks it Cancelled: it moves to the Cancelled filter with no Edit button, disappears from flight search, and its Confirmed bookings are cancelled with a 100% refund.
6. **Ownership** (`ACC-11`): log in as the second airline's moderator and open the first airline's flight URL: you are sent to `/forbidden`.
7. **Reference data in other modules** (`GEN-12`): the currency dropdown on `/account`, country suggestions on `/itineraries/new` and the airport pickers in flight search all load the seeded data.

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

**Frontend Test Flow (`http://localhost:3001`):**

1. **Admin Hotel Creation (`/admin/hotels/new`) — HTL-01**
   - Log in as an administrator.
   - Create a hotel using valid profile details.
   - Verify required field validation and successful creation.
   - Confirm that non-admin users cannot access the page.

2. **Moderator Creation (`/admin/moderators/new`) — ACC-13**
   - Log in as an administrator.
   - Create a hotel moderator and assign an existing hotel.
   - Verify invalid provider IDs and duplicate email handling.
   - Confirm that the moderator can manage only their assigned hotel.

3. **Hotel Overview (`/dashboard/hotel`)**
   - Log in as the assigned hotel moderator.
   - Verify the dashboard displays the correct hotel.
   - Check the links to hotel profile, rooms, availability, policies, and reservations.
   - Verify that other users cannot access the protected dashboard.

4. **Hotel Profile (`/dashboard/hotel/profile`) — HTL-01**
   - Open the assigned hotel profile.
   - Edit hotel details and save.
   - Upload or remove hotel photos.
   - Refresh and confirm that the changes persist.

5. **Room Management (`/dashboard/hotel/rooms`) — HTL-03**
   - Create a room with a name, type, beds, occupancy, and price.
   - Verify required fields and invalid numeric inputs.
   - Edit a room and confirm the updated details.
   - Deactivate and reactivate a room using the confirmation dialogs.
   - Test room deletion and verify backend restrictions.
   - Verify prices display using the shared currency formatter.

6. **Room Availability (`/dashboard/hotel/availability`) — HTL-04**
   - Select a date range to view availability.
   - Create Available and Blocked date ranges.
   - Test invalid dates and overlapping availability records.
   - Edit and delete a range.
   - Verify overlapping reservations are displayed.
   - Check keyboard accessibility of the date and status fields.

7. **Hotel Policies (`/dashboard/hotel/policies`) — HTL-09/10**
   - Configure check-in and check-out times.
   - Create cancellation tiers and refund percentages.
   - Verify invalid inputs and cancellation policy validation.
   - Save and refresh to confirm persistence.
   - Open the public hotel page to verify the policies appear correctly.

8. **Moderator Reservations (`/dashboard/hotel/reservations`) — HTL-22**
   - Log in as the hotel moderator.
   - Verify guest names, reservation references, dates, statuses, and room information.
   - Verify reservation totals use the shared currency formatter.
   - Check the empty state when there are no reservations.
   - Verify access is restricted to the assigned hotel.
   - Note: the current backend controller does not forward the `page` parameter, so only the first page can be displayed.

9. **Public Hotel Reviews (`/hotels/[id]`) — HTL-24**
   - Open a public hotel details page.
   - Verify the average rating, rating count, reviewer names, and comments.
   - Verify the empty state when no reviews exist.
   - Check pagination when multiple review pages are available.
   - Log in as a regular user and verify that every review has a Report button.
   - Click Report, enter a reason, and submit the report.
   - Verify that the report appears in the admin reports queue.
   - Verify that duplicate reports are handled correctly.

10. **Guest Review Management (`/my-hotel-reviews`, `/my-hotel-reviews/[bookingId]`) — HTL-23**
    - Log in as a regular guest.
    - Verify that only Completed reservations are eligible for review.
    - Select a Completed booking and submit a rating from 1 to 5.
    - Add an optional comment of up to 1,000 characters.
    - Refresh and verify the saved review.
    - Edit the review and verify the changes.
    - Delete the review using the shared ConfirmDialog.
    - Confirm the public hotel's review list updates.
    - Verify ownership restrictions and duplicate-review prevention.
    - Pending: review create/edit/delete integration testing requires a Completed test reservation.

**Frontend Validation:**

Run from the `frontend` directory:

    npx next typegen
    npx tsc --noEmit
    npm run lint
    npm run build

Latest local results: TypeScript passed, production build passed, and ESLint reported zero errors with one unrelated Flights warning.

**Rendering and SEO (PDF section 9):**
| Route | Rendering (SSR/ISR/SSG/CSR) | Reason | SEO metadata |
| --- | --- | --- | --- |
| `/admin/hotels/new` | SSR | Admin authorization is checked on the server; hotel creation uses an interactive form. | Private admin page; no indexing recommended. |
| `/admin/moderators/new` | SSR | Admin authorization is checked on the server; moderator creation uses an interactive form. | Private admin page; no indexing recommended. |
| `/dashboard/hotel` | SSR | Dashboard information depends on the authenticated hotel moderator and assigned hotel. | Private dashboard; no indexing recommended. |
| `/dashboard/hotel/profile` | SSR + CSR | The server loads the assigned hotel; client components handle profile editing and photo management. | Private management page; no indexing recommended. |
| `/dashboard/hotel/rooms` | SSR + CSR | The server enforces moderator access; client components handle room creation, editing, activation, and deletion. | Private management page; no indexing recommended. |
| `/dashboard/hotel/availability` | SSR + CSR | The server checks hotel moderator access; client components manage availability dates and status changes. | Private management page; no indexing recommended. |
| `/dashboard/hotel/policies` | SSR + CSR | Hotel policies are loaded for the assigned moderator; client forms handle policy updates. | Hotel policies title; `noindex`. |
| `/dashboard/hotel/reservations` | SSR | Reservation data is fetched on the server for the authenticated moderator's assigned hotel. | Hotel reservations title; `noindex`. |
| `/my-hotel-reviews` | SSR | The server loads reservations belonging to the authenticated guest. | My hotel reviews title; `noindex`. |
| `/my-hotel-reviews/[bookingId]` | SSR + CSR | The server validates reservation ownership and eligibility; the client form handles review creation, editing, and deletion. | Review hotel stay title; `noindex`. |
| `/hotels/[id]` — Reviews section | SSR + CSR | The server loads public reviews and pagination data; the shared ReportButton handles client-side report submissions. | Hotel-specific title and description generated on the server. |


The indexing recommendations for admin and dashboard routes should be checked against their current metadata declarations before being treated as implemented.

### Member 5: Hotel Search, Booking and Reviews (Ahmed)
**Requirements:** HTL-11, HTL-12, HTL-15, HTL-16, HTL-17, HTL-18, HTL-20, HTL-21, HTL-23, HTL-24

**Swagger Test Flow (`/api/docs`):**
1. **Search hotels (`GET /api/hotels/search`)** (Public): `destination` (city or country), `checkIn`, `checkOut` and `guests` are required; `rooms` defaults to 1. Only active hotels with enough free rooms for the whole stay (and enough combined occupancy for the guests) are listed. Check-out must be after check-in and check-in cannot be in the past (400).
2. **Filter and sort**: `minPrice`/`maxPrice` (inclusive, cheapest qualifying room per night), `minRating` (1-5, unrated hotels excluded), `sortBy` price or rating with `order`; 10 results per page.
3. **Free rooms (`GET /api/hotels/{id}/rooms/available`)** (Public): with `checkIn` and `checkOut`, lists the rooms free for those dates with type, beds, maximum occupancy, price per night and total stay price.
4. **Reserve (`POST /api/hotel-bookings`)** (User): `hotelId`, `checkIn`, `checkOut` and `rooms[]` (`roomId`, `adults`, `children` ages 0-17). At least one adult, and no room above its maximum occupancy. All rooms are held together for 10 minutes as one Pending Payment reservation; if any room overlaps a Confirmed booking, an active hold or a blocked range, the whole request is rejected and nothing is held. Total = nights x each room's price. An unpaid hold becomes Expired and the rooms are released.
5. **Pay**: accept the hotel policies and pay with Stripe test mode (see Member 6). The reservation becomes Confirmed with a unique booking reference and an in-app notification.
6. **My reservations (`GET /api/hotel-bookings`, `GET /api/hotel-bookings/{id}`)**: grouped as Upcoming, Past and Cancelled (`group` query parameter); another user's reservation is not visible (403/404).
7. **Cancel (`GET /api/hotel-bookings/{id}/refund-preview`, then `POST /api/hotel-bookings/{id}/cancel`)**: whole reservation only, before check-in. The refund uses the hotel's cancellation tiers on the full total; the rooms are released and a refund is created.
8. **Reviews (`POST /api/hotel-bookings/{id}/review`, `PATCH` and `DELETE /api/reviews/{id}`)**: only for a Completed reservation (after check-out), one per reservation, rating 1-5 and an optional review up to 1000 characters. The hotel's average rating is recalculated after each change.
9. **Hotel reviews (`GET /api/hotels/{id}/reviews`)** (Public): average rating, number of ratings and reviews, newest first, paginated.

**Frontend Test Flow (`http://localhost:3001`):**

Start `backend` (`:3000`) and `frontend` (`:3001`). Steps 3 to 7 need a logged-in traveler (`user`) and, for payment, the Stripe setup and `stripe listen` from Member 6. Room availability is set by the hotel moderators, so open the hotel page with your dates first and pick dates that show a free room.

1. **Search hotels (`/hotels`)** (`HTL-11`, `HTL-12`): works logged out. Search a city or country with check-in, check-out and guests. Check that a check-out before the check-in, a past check-in, a minimum price above the maximum, more than 40 guests and more than 10 rooms each show a field error and send no request. Filter by price and rating, sort by price or rating, and page through the results (10 per page). A search with no match shows "No hotels found".
2. **Hotel page and rooms (`/hotels/[id]`)** (`HTL-02`, `HTL-15`): press **View rooms** on a result. The dates carry over and the free rooms show type, beds, maximum occupancy, price per night and total stay price. The Policies card shows the check-in and check-out times and the cancellation tiers. Opened without dates, the page asks for them first. An unknown hotel id shows the 404 page.
3. **Reserve (`/hotels/[id]/book`)** (`HTL-16`, `HTL-18`): tick one or more rooms and continue. Enter the adults and the children's ages (0 to 17) per room. A reservation needs at least one adult, and a room cannot hold more than its maximum occupancy. **Hold rooms and continue to payment** creates one Pending Payment reservation for 10 minutes and opens `/checkout/hotel/[id]`. Logged out, the page sends you to login and back here (`ACC-10`). If a room was just taken, an error says nothing was held.
4. **Pay (`/checkout/hotel/[id]`)** (`PAY-01`, Member 6): accept the policies and pay with `4242 4242 4242 4242`, `12/30`, `123`. With `stripe listen` running, the reservation becomes Confirmed.
5. **My reservations (`/bookings/hotels`)** (`HTL-20`): tabs for Upcoming, Past and Cancelled, 10 per page, with a status badge on each card. A Pending Payment reservation shows **Pay now**.
6. **Details and cancel (`/bookings/hotels/[id]`)** (`HTL-20`, `HTL-21`): shows the stay, rooms with adults and children, status and total. On a Confirmed reservation before check-in, **Cancel reservation** opens the refund preview with the percentage and amount from the hotel's cancellation tiers. Confirming cancels it, and the page then shows the Cancelled badge, the cancellation date, the refund percentage and amount, and the refund status. Once check-in is reached, a note says it can no longer be cancelled.
7. **Review link (`HTL-23`)**: a Completed reservation (check-out passed) shows **Write a review**, which opens `/my-hotel-reviews/[bookingId]`. The card is hidden on every other status.
8. **Hotels for an itinerary (`/itineraries/[id]/hotels`)** (`ITN-25`): open it from your itinerary. Each stay (a city and its dates) lists its hotels, and **View rooms** opens the hotel page with the stay dates filled in. Guests and Rooms are optional (placeholders 2 and 1). An itinerary without days shows "No stays yet", a stay without free rooms shows its own empty state, and a guest count the backend rejects shows its message with the field.
9. **Not your reservation**: another user opening `/bookings/hotels/[id]` is sent to the access denied page (403), and an unknown id shows the 404 page.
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

**Frontend Test Flow (`http://localhost:3001`):**

Set `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...` in `frontend/.env.local` (matching your `STRIPE_SECRET_KEY` Stripe test/sandbox account), keep `stripe listen` running as shown above, and start both `backend` (`:3000`) and `frontend` (`:3001`).

1. **Checkout, Provider Policies & Stripe Payment (`/checkout/[type]/[id]`, `/checkout/success`)** (`PAY-01`, `PAY-02`, `PAY-04`, `GEN-06`):
   - Log in as a traveler (`user`), hold a flight via `/flights` → `/flights/book` (e.g., `CAI → LHR` on `2026-12-10`, `TW 102`) or a hotel reservation, and land on `/checkout/flight/[id]` (or `/checkout/hotel/[id]`).
   - Verify the `Pending Payment` badge, live 10-minute `HoldCountdown`, USD summary, and airport local departure/arrival times (`GEN-06`).
   - Confirm the Stripe payment form stays locked until the **Provider Policies** checkbox is ticked and **Accept Policies & Continue to Payment** is clicked (`PAY-02`).
   - Test a declined card (`4000 0000 0000 0002`) to verify the error alert and **Retry payment**, then pay with `4242 4242 4242 4242` (`12/30`, `123`). Confirm webhook verification lands on `/checkout/success` with `Confirmed` status and booking reference (`PAY-01`, `PAY-04`).
2. **Refund Details (`/checkout/refunds/[id]`)** (`PAY-03`):
   - Cancel a `Confirmed` booking using `RefundPreviewDialog` (`GEN-03`), then open `/checkout/refunds/[id]` (or the **View details** link from the refund notification) to inspect refund amount, currency, reason, and status (`Pending`, `Refunded`, `Failed`).
3. **In-App Notifications (Header Bell & `/notifications`)** (`GEN-01`, `ACC-06`):
   - Confirm the header `NotificationBell` displays the unread count badge (polled with `{ noRefresh: true }`).
   - Open `/notifications`, check pagination (10 per page) and **View details** links, and click **Mark as read** to verify the notification updates and the header badge count decrements immediately.
4. **Admin: All Bookings (`/admin/bookings`)** (`ACC-17`, `GEN-02`, `GEN-04`, `GEN-05`):
   - Log in as `Platform Admin` and open **Admin → Bookings**.
   - Filter by `type` (`flight` | `hotel`), `status`, and `from`/`to` dates (entering `from > to` shows an inline error), test **Reset**, and verify pagination (10 per page).
5. **Admin: Audit Log (`/admin/audit-log`)** (`GEN-07`, `GEN-04`, `GEN-05`):
   - Open **Admin → Audit log**, filter by `action` and `targetType`, test empty state + **Clear filters**, and click **View** on any entry to inspect the full JSON details dialog.
6. **Admin: Providers (`/admin/providers`)** (`ACC-15`, `GEN-03`, `GEN-04`, `GEN-05`):
   - Open **Admin → Providers**, filter/search discovered airlines and hotels (or enter a provider ID), and click **Deactivate** / **Reactivate** with `ConfirmDialog` confirmation. Verify status updates and a corresponding entry appears in `/admin/audit-log`. *(Remember to reactivate test providers after testing.)*
7. **Public Itineraries (`/explore/itineraries`, `/explore/itineraries/[id]`)** (`ITN-21`, `GEN-09`, `ACC-10`):
   - Browse `/explore/itineraries` as a guest or signed-in user, search by keyword and exact country, and open a public itinerary (`/explore/itineraries/[id]`, ISR with `revalidate = 60`).
   - Verify city route, days, activities, and SEO page title.
   - As a guest, clicking **Clone itinerary** or **Report** redirects to `/login` (`ACC-10`). As a signed-in traveler, **Clone itinerary** creates an independent **Private** copy under `/itineraries/[newId]` with original-author attribution, and **Report** submits an itinerary report (`GEN-09`).

### Member 7: Itineraries, Budgets and Travel Context (Arwa Wahba)

**Itineraries (ITN-01, ITN-03)**
- `POST /api/itineraries` creates an itinerary (title, one or more `countries`, start date, optional `isPublic`). `GET /api/itineraries` lists my itineraries (paginated), and `GET`, `PATCH` and `DELETE /api/itineraries/{id}` view, edit and delete one. Deleting removes its days, activities and budget entries.
- Every itinerary route is owner-only through `ItinerariesService.getOwnedOrFail`; another user gets `404`.

**Days (ITN-05, ITN-07, ITN-08)**
- `POST /api/itineraries/{id}/days` adds a day with a city, optionally at a position. `PATCH .../days/{dayId}` changes its city, `DELETE .../days/{dayId}` removes it with its activities, and `PATCH .../days/reorder` reorders days.
- Days are renumbered after every change. Dates are derived from the itinerary start date and the day number, and `GET .../days` also returns city groups (consecutive days in the same city).

**Activities and images (ITN-10, ITN-12)**
- `POST /api/itineraries/{id}/days/{dayId}/activities` adds an activity; `PATCH` and `DELETE /api/activities/{id}` edit and remove it. `endTime` must be after `startTime`.
- Images: upload with `POST /api/uploads/images` (`context=activity`), then attach the returned URLs with `POST /api/activities/{id}/images` `{ "imageUrls": ["..."] }`. Maximum five per activity, duplicates and unknown files are rejected. `DELETE /api/activities/{id}/images/{imageId}` removes one, where `imageId` is the filename (last part of the URL); `404` if it is not attached.

**Budgets and exchange rates (ITN-14, ITN-16, ITN-18)**
- `POST /api/itineraries/{id}/days/{dayId}/budgets` adds a budget entry to a day; `PATCH` and `DELETE /api/budgets/{id}` edit and remove it. `POST /api/itineraries/{id}/transport-costs` adds an intercity transport cost; `PATCH` and `DELETE /api/transport-costs/{id}` edit and remove it.
- `GET /api/itineraries/{id}/budgets` lists all entries in their original currencies. `GET /api/itineraries/{id}/budgets/summary` converts everything to one target currency using live rates (needs `FXRATES_API_KEY` in `backend/.env`).

**Public itineraries (ITN-20, ITN-21)**
- `GET /api/itineraries/public/search` searches public itineraries by text or country, and `GET /api/itineraries/public/{id}` shows one with its days and activities. Both work without login; hidden (moderated) itineraries return `404`.
- `POST /api/itineraries/{id}/clone` copies a public itinerary into my own private copy, keeping attribution to the original.

**Hotels and flights context (ITN-25, ITN-26)**
- `GET /api/itineraries/{id}/flights` returns one leg for every change of city between consecutive days, with the flights on the travel day from the existing flight search (`FlightsService.searchFlights`). City names are matched to the seeded cities and airports; a city without an airport returns an empty list with a note. Optional: `adults`, `children`, `infants`, `cabinClass`.
- `GET /api/itineraries/{id}/hotels` groups consecutive days in the same city into a stay (check-in on the first day, check-out the day after the last) and runs the existing hotel search (`HotelSearchService.search`) for each. Stays without hotels or with past dates return an empty list with a note. Optional: `guests`, `rooms`.
- Both are owner-only. To see results, use seeded cities (Cairo, Dubai, London, New York, Paris, Tokyo, Riyadh, Frankfurt) and future dates that have flights and hotels.

**Swagger test flow**
1. Log in, create an itinerary with a future start date, and add days for Cairo, Cairo, Dubai, London.
2. `GET .../days`: the dates follow the start date, and Cairo appears as one city group.
3. Add an activity, upload an image, attach it, then remove it.
4. Add a budget entry and a transport cost, then call `.../budgets/summary` with a target currency.
5. `GET .../flights` returns 2 legs (Cairo→Dubai, Dubai→London), and `GET .../hotels` returns 3 stays (2, 1 and 1 nights).
6. Make the itinerary public, find it with `public/search`, and clone it as a second user.
7. As a second user, any private route on the first user's itinerary returns `404`; logged out returns `401`.

**Tests:** `npm test -- src/itineraries`

**Frontend Test Flow (`http://localhost:3001`):**

Start the backend (`cd backend` → `npm run start:dev`) and the frontend in a second terminal (`cd frontend` → `npm run dev`). Log in at `/login` with `barwa.test1@example.com` / `Test@12345` (second user: `m7-user2@example.com` / `Test@12345`). All itinerary pages need login; logged-out users are sent to `/login`.

1. **My itineraries (`/itineraries`)** (Registered User, Dynamic SSR) (`ITN-03`):
   - Paginated list using the shared `ItineraryCard` (title, countries, start date, number of days, public/private).
   - With no itineraries, an empty state with a create button is shown; with more than 10, the pagination bar appears.
   - **Delete** opens a confirm dialog: Cancel keeps the itinerary, Confirm deletes it and refreshes the list.
2. **Create itinerary (`/itineraries/new`)** (Registered User) (`ITN-01`):
   - Submitting empty shows errors on title, countries and start date; the same country cannot be added twice.
   - Add one or more countries (e.g. Egypt, Italy), pick a start date and public/private, then submit. You land on the editor of the new itinerary.
3. **Itinerary page (`/itineraries/[id]`)** (Registered User, owner only):
   - Shows the city route (e.g. "Cairo · days 1–2 → Dubai · day 3"), each day with its date, city and activities with images.
   - **Search flights** opens `/itineraries/[id]/flights` (`ITN-26`, see Member 3); **Edit** opens the editor.
4. **Editor: Days (`/itineraries/[id]/edit`)** (`ITN-05`, `ITN-07`, `ITN-08`):
   - Add days with cities (Cairo, Cairo, Dubai, London): dates follow the start date and the city route updates.
   - Add a day at a position (e.g. 2): it is inserted and later days shift. Change a day's city and Save; **Up**/**Down** reorder; **Delete** asks for confirmation.
5. **Editor: Activities and images** (`ITN-10`, `ITN-12`):
   - Add an activity with a title and optional start/end time and description; an end time before the start time is rejected.
   - Edit the activity and clear its times or description, then refresh the page: they stay cleared.
   - Upload up to 5 JPG/PNG images per activity (the uploader blocks more), then remove one.
6. **Editor: Budget entries per day** (`ITN-14`):
   - Submitting empty shows errors on category and amount; amount `12.345` and currency `EU` are rejected.
   - Currency `XYZ` shows the backend error "Unsupported currency code".
   - Add Food / "Dinner" / 25.50 / EUR: the row appears and the total updates. Edit it and clear the description (stays cleared after refresh). Delete asks for confirmation.
7. **Editor: Transport between cities** (`ITN-16`):
   - From `Rome` To `rome` shows "From and To must be different cities".
   - Add Rome → Florence, mode `train`, 30 EUR; edit it and clear the mode; delete with confirmation.
8. **Editor: Total budget** (`ITN-18`):
   - With entries in EUR and USD, the card shows the total, daily and transport subtotals, and each conversion with its rate and the rates' date. It refreshes after every add, edit or delete.
   - Type `EGP` and click **Convert**: everything is shown in EGP. `AB` shows a field error; `XYZ` shows "Unsupported currency code".
9. **Editor: Visibility** (`ITN-20`):
   - The Visibility card at the top of the editor shows Private by default.
   - Turn the switch on: toast "Itinerary is now public", and after a refresh it stays on. The itinerary page and the list show the **Public** badge.
   - Turn it off again: the badge goes back to **Private**.
10. **Editor: Details and several days** (`ITN-01`, `ITN-05`):
   - Countries (Create and Details) can only be picked from the full country list; free text like "Prague" is rejected.
   - The Details card edits title, countries and start date; changing the start date moves every day's date.
   - In Days, "Number of days" adds several consecutive days in one city (e.g. Prague × 4); with a position, they go in one after another from there.
11. **Ownership:** logged in as the second user, opening the first user's `/itineraries/[id]` or `/itineraries/[id]/edit` shows the not-found page.

**Frontend checks** (from `frontend`):
```powershell
npx next typegen
npx tsc --noEmit
npm run lint
```


## Bonus features

### ITN-28: Print / Export Itinerary as PDF (Ziad Islam)
- **What it does:** Adds a **Print / Save as PDF** button on `/itineraries/[id]` with scoped print styles that hide the site header, footer, and action buttons and keep each day card intact across page breaks.
- **How to test:** Open any owned itinerary at `/itineraries/[id]`, click **Print / Save as PDF**, and verify in the browser print preview that the itinerary title, dates, city route, and day-by-day activities render cleanly without navigation chrome, and can be saved as a PDF.

### ITN-27: Link Confirmed Flight & Hotel Bookings to Itinerary Days (Ziad Islam)
- **What it does:** Adds `GET/POST/DELETE /api/itineraries/:id/bookings` backed by the `ItineraryBookingLink` collection so registered users can attach their Confirmed flight or hotel bookings to specific itinerary days. Linked booking totals automatically feed `GET /api/itineraries/:id/budgets/summary` (`linkedBookingsTotal` + `total`) and are shown on `/itineraries/[id]/edit` and `/itineraries/[id]`. Links whose booking is later cancelled or expired are automatically excluded from both the list and the budget summary.
- **How to test:** Open `/itineraries/[id]/edit` on an itinerary with at least one day, pick a Confirmed flight or hotel booking and a day in **Linked Confirmed Bookings**, click **Link**, and verify the **Total budget** card updates to include the linked booking amount and the booking appears on `/itineraries/[id]`. Unlink with confirmation and verify the budget recalculates.
- **Unit tests:** `npm --prefix backend test -- src/itineraries/itinerary-bookings.service.spec.ts`

### BLG-13: Attach Itinerary to Blog Post (Ziad Islam)
- **What it does:** Adds an optional `itineraryId` field on `BlogPost` (accepted in `POST /api/blog/posts` and `PATCH /api/blog/posts/:id` with owner validation), returns `attachedItinerary` on `GET /api/blog/posts/:id` when public (or to the owner/admin), adds an itinerary picker in the blog post editor, and renders an `ItineraryCard` on `/blog/[id]`.
- **How to test:** Open `/blog/new` or `/blog/[id]/edit`, select one of your public itineraries in **Attach itinerary (optional)**, publish/save the post, and open `/blog/[id]` to verify the attached itinerary card appears and links to `/explore/itineraries/[id]`.
- **Unit tests:** `npm --prefix backend test -- src/blog/blog-itinerary.spec.ts`

### BON-02: Favourites (Hotels & Public Itineraries) (Ziad Islam)
- **What it does:** Adds the `Favourite` collection and `GET/POST/DELETE /api/favourites` endpoints for saving active hotels and public itineraries, a heart toggle button (`FavouriteButton`) on `/hotels/[id]` and `/explore/itineraries/[id]`, and a protected `/favourites` page listing saved items with remove controls.
- **How to test:** Log in as a registered user, visit `/hotels/[id]` and `/explore/itineraries/[id]`, click **Save** (heart button), then open `/favourites` to verify both appear and can be removed cleanly. As a guest, clicking **Save** redirects to `/login`.
- **Unit tests:** `npm --prefix backend test -- src/favourites/favourites.service.spec.ts`

### HTL-26: Hotel Moderator Reply to Review (Ziad Islam)
- **What it does:** Adds an optional `reply` subdocument on `Review`, adds `POST /api/reviews/:id/reply` restricted to the owning hotel moderator, displays the hotel's response on `/hotels/[id]`, and shows an inline **Reply as hotel** / **Edit reply** box to the owning hotel moderator.
- **How to test:** Log in as a hotel moderator, open your hotel's public page `/hotels/[id]`, click **Reply as hotel** on a guest review, submit a response, and verify the response appears under the review for all visitors.
- **Unit tests:** `npm --prefix backend test -- src/reviews/reviews.reply.spec.ts`

### BON-01: Admin Analytics Dashboard (Ziad Islam)
- **What it does:** Adds read-only `GET /api/admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD` (Admin only) aggregating Confirmed and Completed bookings and revenue per airline and hotel, plus `/admin/analytics` with period filtering, KPI cards, and provider tables.
- **How to test:** Log in as Admin, open `/admin/analytics`, verify total bookings/revenue and airline/hotel tables, and filter by a `from` / `to` date range.
- **Unit tests:** `npm --prefix backend test -- src/admin/admin-analytics.service.spec.ts`

### FLT-28: Flight Seat Selection (Ziad Islam)
- **What it does:** Adds `GET /api/flight-bookings/:id/seats` (cabin-scoped occupied seats & exact cabin capacity), hardens `PATCH /api/flight-bookings/:id/seat` (Confirmed-only, seat format & cabin capacity validation, infant guard, cabin-scoped collision check), and renders an interactive `SeatSelector` cabin map showing exact `totalSeats` on `/bookings/flights/[id]` with seat badges on passengers.
- **How to test:** Open a Confirmed booking at `/bookings/flights/[id]`, pick a passenger in **Seat Selection**, click any available seat (e.g. `1A`), and verify the seat badge updates and cannot be claimed by another passenger in the same cabin on that flight.
- **Unit tests:** `npm --prefix backend test -- src/flight-bookings/flight-bookings.seat.spec.ts`

### GEN-01-B: Optional SMTP Email Delivery (Ziad Islam)
- **What it does:** Adds a global `MailModule` / `MailService` powered by `nodemailer` that is completely optional via `.env` (`SMTP_HOST` unset = safe no-op). When configured (e.g., with Ethereal in dev), in-app notifications (`NotificationsService.createForUser` / `createForUsers`) and provider moderator invitations (`AdminProvidersService.createModerator`) also dispatch emails fire-and-forget inside `try/catch` so an email failure never breaks an in-app notification, booking, or admin action. Ethereal preview URLs are logged automatically.
- **How to test:** Leave `SMTP_HOST` unset to verify normal flows work unchanged. To test delivery, create a free inbox at `https://ethereal.email`, set `SMTP_HOST=smtp.ethereal.email`, `SMTP_PORT=587`, `SMTP_USER`, and `SMTP_PASS` in `backend/.env`, trigger a booking notification or create a moderator, and open the logged Ethereal preview URL.
- **Unit tests:** `npm --prefix backend test -- src/mail/mail.service.spec.ts`

### ACC-02: Email Verification Before Booking (Ziad Islam)
- **What it does:** Feature-flagged behind `REQUIRE_EMAIL_VERIFICATION=true` (defaults to `false`). When enabled, newly registered users receive a 24-hour verification link (`/verify-email?token=...`) via `MailService` (SHA-256 token hash stored on `User`), and unverified users (`emailVerified === false`) receive `403 Forbidden` when trying to hold flights (`POST /api/flight-bookings/hold`) or reserve hotels (`POST /api/hotel-bookings`). Existing accounts without `emailVerified` count as verified so all existing test accounts keep working. Adds `GET /api/auth/verify-email?token=...`, `POST /api/auth/resend-verification`, and the `/verify-email` frontend page.
- **How to test:** Set `REQUIRE_EMAIL_VERIFICATION=true` and SMTP (Ethereal) in `backend/.env`. Register a new user, sign in, try to hold a flight or hotel (blocked with 403), open the verification link from the Ethereal email (`/verify-email?token=...`), confirm the success banner, and retry booking (now allowed). Existing seeded accounts continue booking normally without re-verifying.
- **Unit tests:** `npm --prefix backend test -- src/auth/auth.verification.spec.ts`

### FLT-27: Change Flight Date / Flight (Ziad Islam)
- **What it does:** Adds a purely additive `FlightChangeService` (`GET /api/flight-bookings/:id/change-options` and `PATCH /api/flight-bookings/:id/change-flight`) without altering existing hold, checkout, refund, or webhook logic. Allows switching a Confirmed future booking to another Scheduled flight on the same route with sufficient seats in the same cabin: positive fare differences collect payment via Stripe Elements before atomically swapping seats; lower fares atomically swap seats and issue a Stripe partial refund on the original `paymentId`; equal fares swap seats with no extra charge. Adds a **Change Flight** panel on `/bookings/flights/[id]`.
- **How to test:** With Stripe test keys configured (`STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, and `stripe listen`), ensure two Scheduled flights exist on the same route (e.g. `CAI → LHR`) at different prices. Open a Confirmed booking at `/bookings/flights/[id]`, click **Find alternative flights** in **Change Flight**, and test switching to a more expensive flight (Stripe Elements card `4242...` collects the fare difference), a cheaper flight (partial refund issued), or an equal-fare flight.
- **Payments and refunds:** a fare-difference payment is stored as a second payment of the booking, so a later cancellation refund is split over the original and the fare-difference payments (never more than each one can return). A cheaper flight's refund is recorded as a Refund (reason `flight_change`) with a "Refund update" notification (PAY-03). If the new flight sells out after paying, the fare-difference payment is refunded at once.
- **Unit tests:** `npm --prefix backend test -- src/flight-bookings/flight-change.service.spec.ts src/payments/payments.flight-change.spec.ts`
