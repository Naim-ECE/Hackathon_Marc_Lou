# syntax=docker/dockerfile:1
# Krishi Connect API + Socket.IO server (Node 22, Prisma 6).
# Build:  docker build -t krishi-server ./server
# Run:    docker run --env-file server/.env -p 10000:10000 krishi-server

FROM node:22-slim AS base
# Prisma's query engine needs OpenSSL; ca-certificates for Neon/Cloudinary/Gemini TLS.
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ---- build: full dependencies, generate Prisma client, compile TypeScript ----
FROM base AS build
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --include=dev; else npm install --include=dev; fi
COPY . .
RUN npx prisma generate && npx tsc
# This stage is also used by docker-compose for one-off tools (seed, import:prices, tests).

# ---- runtime: production dependencies only ----
FROM base AS runtime
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi
COPY prisma ./prisma
RUN npx prisma generate
COPY --from=build /app/dist ./dist
COPY scripts ./scripts
COPY data ./data
USER node
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||10000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Applies migrations (or db push if none are committed), then starts the API.
CMD ["node", "scripts/start.cjs"]
