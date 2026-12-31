# Gamer-IN

Gamer-IN, branded in the interface as **GameRIN**, is a full-stack social platform for gamers. It brings together a social feed, game discovery, communities, profiles, achievements, follows, notifications, and media posts in a dark gaming-focused interface.

## Screenshots

### Game discovery

![Seeded game catalog](docs/screenshots/games.png)

### Explore feed

![Seeded Explore feed](docs/screenshots/explore.png)

## Highlights

- Account registration and JWT-based sign-in, with live username availability.
- **Real password reset by email** — hashed 6-digit OTP codes delivered over SMTP (Gmail, Resend, Brevo, …) with a console fallback for local development. Responses never reveal whether an account exists, and the code is never returned by the API.
- Gamer profiles with platforms, favourite games, currently playing status, banners, avatars, accent colours, reputation and levels.
- Social posts with game/platform tags, images or videos, likes, threaded comments, hashtags, @mentions, **editing** and post detail views.
- **Saved posts** — bookmark anything and find it later under Saved.
- **Community moderation** — one-tap reporting with seven reasons, automatic hiding of posts after 3 distinct reports, a moderation queue for admins (dismiss / restore / remove), and user suspension with account-wide lockout.
- **Admin panel** at `/admin` (reports queue + user management) for accounts with the `admin` role.
- **Account self-deletion** with password confirmation — removes posts, comments, likes, follows, memberships and uploads (GDPR-style).
- Searchable game catalogue, game hubs, communities, creators, global search and trending content.
- Follow graph, activity feed, notifications (likes, comments, replies, follows, mentions, achievements, system) and achievement-based progression.
- Production hardening: Helmet, CORS allow-list, global + per-endpoint rate limiting (300 req/min API, 40/15min auth, 5/hour reset codes), proxy-aware throttling, and upload type/size validation.
- Demo seeding that creates games, communities, accounts, posts, media, comments, follows and likes.

## Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 6, React Router 7, Axios, custom CSS |
| Backend | Node.js 20+, Express 4, Mongoose 8, JWT, bcrypt, Nodemailer |
| Database | MongoDB (local or Atlas) |
| Uploads | Multer for image and video uploads (disk-backed) |

## Repository layout

```text
Gamer-IN/
|- frontend/       React single-page application
|  |- src/pages/   Screen-level UI routes
|  |- src/components/ Reusable interface components
|  |- src/context/ Authentication and toast state
|  `- src/services/ API client and endpoint definitions
|- backend/        Express API
|  |- controllers/ Route handlers
|  |- models/      Mongoose data models
|  |- routes/      API routing
|  |- services/    Feed, notifications, progression and email logic
|  |- seed/        Base and demo database seeders
|  `- middleware/  Auth, validation, uploads and errors
`- docs/screenshots/ Captured application output
```

## Getting started (local)

### Prerequisites

- Node.js 20 or later
- npm
- MongoDB locally or a MongoDB Atlas connection string

### Backend

```bash
cd backend
npm install
copy .env.example .env    # then set MONGO_URI and a long JWT_SECRET
npm run dev
```

### Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. During development, Vite proxies `/api` and `/uploads` to the Express API at port `5000`.

## Demo data

After MongoDB is available, populate the app with realistic development data:

```bash
cd backend
npm run seed:reset:demo
```

Use the demo account (it is also the **admin** for the moderation panel):

```text
Username: suyogplays
Password: GameRIN123
```

The demo password is strictly for local seeded data. Do not use it in production.

## Commands

| Location | Command | Purpose |
| --- | --- | --- |
| `frontend/` | `npm run dev` | Start the Vite development server |
| `frontend/` | `npm run build` | Produce a production frontend bundle |
| `backend/` | `npm run dev` | Start Express with file watching |
| `backend/` | `npm start` | Start Express normally |
| `backend/` | `npm run seed` | Seed base games, achievements and communities |
| `backend/` | `npm run seed:demo` | Add demo users and social content |
| `backend/` | `npm run seed:reset:demo` | Reset and create the complete demo dataset |
| `backend/` | `npm run recount` | Recompute all denormalised counters |

---

# Deployment

The app deploys as **one service**: in production Express serves both the API and the built React client from `frontend/dist`, with an SPA fallback for deep links. You only need a Node host plus a MongoDB database.

## Step 0 — Create your MongoDB database (required)

The easiest option is **MongoDB Atlas** (free M0 tier is fine to start):

1. Go to <https://www.mongodb.com/cloud/atlas> → create a free cluster.
2. Database Access → add a user with a strong password.
3. Network Access → allow access from `0.0.0.0/0` (or your host's IPs).
4. Copy the SRV connection string, e.g.
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/gamerin`

Keep this string — every option below asks for it as `MONGO_URI`.

## Step 1 — Generate a JWT secret

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Option A — Render (easiest, free tier available)

A blueprint is included ([render.yaml](render.yaml)).

1. Push this repository to GitHub.
2. On <https://render.com> → **New → Blueprint** → select the repo.
3. When prompted, paste:
   - `MONGO_URI` — your Atlas string from step 0
   - `JWT_SECRET` — from step 1
   - `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` — optional but recommended so password reset emails actually send
4. Deploy. Render builds the frontend, starts the API, and health-checks `/api/health`.

After the first deploy, open the Render **Shell** and seed the catalogue:

```bash
cd backend && npm run seed
```

> Free Render instances have ephemeral disks — uploaded images/clips are cleared on redeploy. For persistent media use a paid disk, or deploy the Docker image to a VM (Option C).

## Option B — Railway / Fly.io

Both work with the included Dockerfile:

```bash
# Railway
railway init && railway up
# then set MONGO_URI, JWT_SECRET in the dashboard, and run `npm run seed` once

# Fly.io
fly launch --no-deploy        # detects the Dockerfile
fly secrets set MONGO_URI="..." JWT_SECRET="..." SMTP_HOST=... SMTP_USER=... SMTP_PASS=...
fly deploy
```

## Option C — Any VPS with Docker (full control, persistent uploads)

```bash
cd backend && cp .env.example .env   # set JWT_SECRET (required), SMTP_* optional

docker compose up -d --build         # starts MongoDB + the app on :5000
docker compose exec app node seed/seed.js   # seed games/communities/achievements
```

Media persists in the `uploads` Docker volume and the database in `mongo_data`. Put Nginx or Caddy in front for TLS, or tunnel through Cloudflare.

## Email for password resets (recommended in production)

Without SMTP the reset code is only printed in the server console — fine for local testing, not for real users. Configure any provider:

| Provider | SMTP_HOST | Notes |
| --- | --- | --- |
| Gmail | `smtp.gmail.com` | Enable 2FA, create an App Password, use it as `SMTP_PASS` |
| Resend | `smtp.resend.com` | `SMTP_USER=resend`, `SMTP_PASS=your API key` |
| Brevo | `smtp-relay.brevo.com` | 300 emails/day free |

## Production checklist

- [ ] `NODE_ENV=production`
- [ ] `JWT_SECRET` set to a long random string (never the example value)
- [ ] `MONGO_URI` points at Atlas/managed Mongo — never `127.0.0.1`
- [ ] `CLIENT_ORIGIN` set to your public URL (comma-separate extra origins)
- [ ] SMTP configured so password resets actually email the code
- [ ] Seed run once (`npm run seed`) so games/communities/achievements exist
- [ ] Create your real admin: register normally, then `db.users.updateOne({username:'you'},{$set:{role:'admin'}})` in Atlas
- [ ] Change/remove the seeded demo accounts before going live (`npm run seed:reset` without `--demo` wipes them)

## Verification

The frontend production build succeeds with `npm run build` from `frontend/`. All core flows (auth, posts, comments, likes, bookmarks, reports, moderation, suspension, account deletion, password reset) were smoke-tested end-to-end against a live server.

## Security and version control

Environment files, `node_modules`, build output, logs and user-uploaded media are intentionally ignored. Commit `.env.example`, never real `.env` values. Uploaded-media folders contain a `.gitkeep` placeholder so the required directory structure is retained.
