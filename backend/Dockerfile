FROM node:24-bookworm-slim AS workspace

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json yarn.lock ./
COPY backend/package.json backend/

FROM workspace AS dependencies
RUN yarn install --frozen-lockfile --non-interactive

FROM dependencies AS build
COPY backend/ backend/
RUN yarn workspace backend prisma generate \
  && yarn workspace backend build

FROM dependencies AS migration
COPY backend/prisma.config.ts backend/
COPY backend/prisma/ backend/prisma/
WORKDIR /app/backend
USER node
CMD ["yarn", "prisma", "migrate", "deploy"]

FROM workspace AS runtime
ENV NODE_ENV=production PORT=3001
RUN yarn install --frozen-lockfile --non-interactive --production
COPY --from=build /app/node_modules/.prisma/ node_modules/.prisma/
WORKDIR /app/backend
COPY --from=build /app/backend/dist/ dist/
COPY --from=build /app/backend/src/mail/templates/ dist/src/mail/templates/
USER node
EXPOSE 3001
CMD ["node", "dist/src/main.js"]
