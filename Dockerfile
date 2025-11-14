FROM node:18-alpine AS builder

WORKDIR /app

# Install NestJS CLI globally
RUN npm install -g @nestjs/cli

# Copy package files and install dependencies
COPY package*.json ./

RUN npm ci

# Copy source code
COPY . .

# Build both applications
RUN npm run build:user-service && npm run build:api-gateway

# Production stage
FROM node:18-alpine AS production

WORKDIR /app

# Copy package files and install production dependencies only
COPY package*.json ./
RUN npm ci --only=production

# Copy built application from builder stage
COPY --from=builder /app/apps/api-gateway/dist ./apps/api-gateway/dist
COPY --from=builder /app/apps/user-service/dist ./apps/user-service/dist
COPY --from=builder /app/libs/proto ./libs/proto
# Copy docs folder for documentation service (API Gateway needs this)
COPY --from=builder /app/docs ./docs
# Copy migrations folder for tenant database setup
COPY --from=builder /app/migrations ./migrations

# Expose ports for API Gateway and User Service
EXPOSE 3000
EXPOSE 5002

# Use entrypoint script to start services based on arguments
COPY docker-entrypoint.sh /
RUN chmod +x /docker-entrypoint.sh
ENTRYPOINT ["/docker-entrypoint.sh"] 