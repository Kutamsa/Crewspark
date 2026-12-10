# Standalone Freelance Marketplace & Workroom Platform

A completely decoupled, self-sustaining full-stack application for managing client-freelancer gigs, project bidding, escrow milestone contracts, real-time collaboration workrooms, E2EE messaging, and live meetings.

---

## Architecture

- **`client/`**: Next.js 16 (App Router, Turbopack, React 19, Tailwind CSS v4, Lucide icons, Radix UI).
  - Standalone web client running on port `3001`.
  - Inlined authentication, real-time sockets, E2EE messaging provider, and UI components.
- **`server/`**: NestJS 11 (Fastify, Mongoose, Socket.io, BullMQ, Redis).
  - Dedicated freelance API running on port `4000`.
  - Escrow payments, milestones, workroom chat, gig catalog, proposal bidding, file upload, and meeting coordination.
- **`docker-compose.yml`**: Pre-configured MongoDB 7 and Redis services.

---

## Quick Start

### 1. Start Infrastructure (MongoDB & Redis)
```bash
docker compose up -d
```

### 2. Start Backend API Server
```bash
cd server
npm install
npm run dev
# Running on http://localhost:4000
```

### 3. Start Frontend Web Client
```bash
cd client
npm install
npm run dev
# Running on http://localhost:3001
```

---

## Migration Documentation
All details regarding the decoupling from the original monorepo can be found in [MIGRATION_LOG.md](./MIGRATION_LOG.md).

