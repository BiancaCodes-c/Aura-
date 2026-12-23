# Use the shared small-deploy image instead: infra/docker/Dockerfile
# with AURA_ENTRY=services/token-gateway/src/index.ts (see docker-compose.yml).
FROM node:22-alpine
WORKDIR /app
COPY . .
EXPOSE 4200
CMD ["node", "src/index.ts"]
