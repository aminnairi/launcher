FROM node:26.15.0 AS development

USER node
WORKDIR /home/node

# ---- Build stage: install workspace dependencies and compile everything ----
FROM node:26.15.0 AS build

WORKDIR /home/node

# Manifests first (better layer caching), then the full source tree.
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/server/package.json apps/server/package.json
RUN npm install

COPY tsconfig.json ./
COPY apps/web apps/web
COPY apps/server apps/server
RUN npm run build

# ---- Production stage: static web build + bundled server, no dev tooling ----
FROM node:26.15.0 AS production

ENV NODE_ENV=production \
    PORT=8000

USER node
WORKDIR /home/node

# Server bundle (single self-contained file, Node builtins only)
COPY --from=build /home/node/apps/server/dist ./apps/server/dist
COPY --from=build /home/node/apps/server/package.json ./apps/server/package.json
# Default configuration: the example file, baked in as config.json
# (override by bind-mounting your own config.json over it)
COPY --from=build /home/node/apps/server/config.example.json ./apps/server/config.json
# Compiled web app, served by the server at ../web/dist relative to the bundle
COPY --from=build /home/node/apps/web/dist ./apps/web/dist

WORKDIR /home/node/apps/server
EXPOSE 8000

CMD ["node", "dist/index.js"]
