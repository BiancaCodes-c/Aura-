# Aura small-deploy image. Zero dependencies: Node 22 runs the TypeScript
# sources directly (type stripping). Build context is the scaffold root.
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY services ./services
COPY packages/sdk-js/src ./packages/sdk-js/src
RUN addgroup -S aura && adduser -S aura -G aura && mkdir -p /data && chown aura:aura /data
USER aura
# AURA_ENTRY selects the service: identity-core or token-gateway index.ts
ENV AURA_ENTRY=services/token-gateway/src/index.ts
CMD ["sh", "-c", "node $AURA_ENTRY"]
