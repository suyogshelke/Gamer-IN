# Gamer-IN

Gamer-IN, branded in the interface as **GameRIN**, is a full-stack social platform for gamers. It brings together a social feed, game discovery, communities, profiles, achievements, follows, notifications, and media posts in a dark gaming-focused interface.

## Screenshots

### Game discovery

![Seeded game catalog](docs/screenshots/games.png)

### Explore feed

![Seeded Explore feed](docs/screenshots/explore.png)

## Highlights

- Account registration and JWT-based sign-in.
- Gamer profiles with platforms, favourite games, currently playing status, banners, avatars, accent colours, reputation and levels.
- Social posts with game/platform tags, images or videos, likes, threaded comments, hashtags and post detail views.
- Searchable game catalogue, game hubs, communities, creators, global search and trending content.
- Follow graph, activity feed, notifications and achievement-based progression.
- Demo seeding that creates games, communities, accounts, posts, media, comments, follows and likes.

## Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, Vite 6, React Router 7, Axios, custom CSS |
| Backend | Node.js 20+, Express 4, Mongoose 8, JWT, bcrypt |
| Database | MongoDB |
| Uploads | Multer for image and video uploads |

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
|  |- services/    Feed, notifications and progression logic
|  |- seed/        Base and demo database seeders
|  `- middleware/  Auth, validation, uploads and errors
`- docs/screenshots/ Captured application output
```

## Getting started

### Prerequisites

- Node.js 20 or later
- npm
- MongoDB locally or a MongoDB Atlas connection string

### Backend

```bash
cd backend
npm install
copy .env.example .env
npm run dev
```

Set `MONGO_URI` and a long `JWT_SECRET` in `backend/.env`. The provided `.env.example` documents the remaining options.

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

Use the demo account:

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

## Verification

The frontend production build succeeds with `npm run build` from `frontend/`.

## Security and version control

Environment files, `node_modules`, build output, logs and user-uploaded media are intentionally ignored. Commit `.env.example`, never real `.env` values. Uploaded-media folders contain a `.gitkeep` placeholder so the required directory structure is retained.
