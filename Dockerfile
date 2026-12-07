# Hirelense Interview Evaluator — production container for Azure (App Service / Container Apps)
FROM node:20-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ---- Dependencies ----
FROM base AS deps
COPY package.json yarn.lock* ./
RUN yarn install --network-timeout 600000

# ---- Build ----
FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN yarn prisma generate
# A DATABASE_URL is only needed at runtime; a dummy keeps the build from failing if read.
ENV NEXT_TELEMETRY_DISABLED=1
RUN yarn build

# ---- Runtime ----
FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=build /app ./
EXPOSE 3000
# Apply schema to the database, then start. Uses `db push` to match the existing schema-first setup.
CMD ["sh", "-c", "yarn prisma db push --skip-generate --accept-data-loss=false || yarn prisma db push --skip-generate; yarn start -p ${PORT:-3000}"]
