# Use the shared small-deploy image instead: infra/docker/Dockerfile
# with AURA_ENTRY=services/identity-core/src/index.ts (see docker-compose.yml).
# Kept as a pointer so nobody builds identity-core as a public service.
FROM node:22-alpine
WORKDIR /app
COPY . .
EXPOSE 4100
CMD ["node", "src/index.ts"]
