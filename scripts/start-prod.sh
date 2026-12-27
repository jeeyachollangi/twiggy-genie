#!/bin/sh
set -e

echo "[start] Syncing Prisma schema to PostgreSQL..."
npx prisma db push --skip-generate

echo "[start] Seeding dataset (idempotent)..."
npx tsx prisma/seed.ts

echo "[start] Starting Twiggy Genie server on port ${PORT:-4000}..."
exec npx tsx backend/src/index.ts
