# Base stage for shared settings
FROM node:20-alpine AS base

# Development/Build stage
FROM base AS builder
WORKDIR /app
COPY package*.json .npmrc* ./
RUN npm install --legacy-peer-deps
COPY . .
RUN npm run build

# Production stage
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json .npmrc* ./
RUN npm install --omit=dev --legacy-peer-deps

COPY --from=builder /app/dist ./dist

# Create a non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nestjs -u 1001
USER nestjs

EXPOSE 4000
CMD ["npm", "run", "start:prod"]
