# ---- Build stage: compile the React client -------------------------------
FROM node:20-alpine AS client-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# VITE_API_URL is empty for single-service deploys: the client calls /api on
# its own origin, which Express serves in the runtime stage below.
ENV VITE_API_URL=
RUN npm run build

# ---- Runtime stage: Express API + built client ---------------------------
FROM node:20-alpine
WORKDIR /app/backend
ENV NODE_ENV=production

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/ ./
# Uploaded media lives here; mount a volume (or use Cloudinary) to keep it.
RUN mkdir -p uploads/avatars uploads/banners uploads/posts

# Bring in the built client so the API can serve the SPA (see server.js).
COPY --from=client-build /app/frontend/dist /app/frontend/dist

EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:5000/api/health >/dev/null 2>&1 || exit 1

CMD ["node", "server.js"]
