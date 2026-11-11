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
_Each member adds a short section here (endpoints, order to call them in Swagger, test data)._

## Member 8: Image uploads (GEN-08)

- `POST /api/uploads/images` accepts multipart fields `context` (`post`, `activity`, `hotel`, or `airline-logo`) and one or more `images` files.
- JPG and PNG files are accepted, up to 5 MB each. Post, activity, and hotel upload batches allow up to five images; an airline-logo batch allows one.
- The response contains a URL for each stored image. `GET /api/uploads/images/:filename` serves that image.
- Files are stored under `backend/uploads` by default. Set `UPLOADS_DIR` to use another server-side directory.
- When attaching a stored image to an existing record, the owning module must call `assertCanAttachImages` with the current and incoming image counts. Remove unneeded files through `UploadsService.removeImage` after the owning module verifies access.