FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json yarn.lock ./
COPY frontend/package.json frontend/
RUN yarn install --frozen-lockfile --non-interactive

COPY frontend/ frontend/
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} NEXT_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN yarn workspace frontend build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/frontend/.next/standalone/ ./
COPY --from=build --chown=node:node /app/frontend/.next/static/ frontend/.next/static/
COPY --from=build --chown=node:node /app/frontend/public/ frontend/public/
USER node
EXPOSE 3000
CMD ["node", "frontend/server.js"]
