FROM node:22-bookworm-slim

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package manifests first for better caching
COPY package.json ./
COPY frontend/package.json ./frontend/package.json

# Remove local-only embedded-postgres before Linux container install to keep image fast & small
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));delete p.devDependencies['embedded-postgres'];fs.writeFileSync('package.json',JSON.stringify(p,null,2));"

RUN npm install --no-audit --no-fund
RUN npm --prefix frontend install --no-audit --no-fund

# Copy project source
COPY prisma ./prisma
COPY dataset ./dataset
COPY backend ./backend
COPY mcp-server ./mcp-server
COPY agent ./agent
COPY frontend ./frontend
COPY scripts ./scripts
COPY tsconfig.base.json ./

# Generate Prisma Client & build React frontend
RUN npx prisma generate
RUN npm --prefix frontend run build
RUN chmod +x scripts/start-prod.sh

ENV NODE_ENV=production
EXPOSE 10000

CMD ["./scripts/start-prod.sh"]
