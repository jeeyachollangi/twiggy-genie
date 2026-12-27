#!/bin/sh
set -e

echo "[start] Syncing Prisma schema to PostgreSQL..."
./node_modules/.bin/prisma db push --skip-generate

echo "[start] Seeding dataset (idempotent)..."
./node_modules/.bin/tsx prisma/seed.ts

echo "[start] Starting Twiggy Genie server on port ${PORT:-4000}..."
exec ./node_modules/.bin/tsx backend/src/index.ts
