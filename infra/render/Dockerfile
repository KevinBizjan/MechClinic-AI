# syntax=docker/dockerfile:1
# Deploy gratuito de un único servicio (sin Caddy, sin VPS propio — p. ej. Render free tier): la API sirve
# también el build de la SPA (app.ts, `webDistDir`), mismo origen que docs/02 §13 asume para la cookie de
# refresh. El deploy "de verdad" sigue siendo infra/docker-compose.prod.yml (Caddy + VPS); este Dockerfile es
# sólo para tener algo público y gratis para la presentación. Contexto: la raíz del monorepo.
#   docker build -f infra/render/Dockerfile -t mechclinic-render .

FROM node:24-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter api... --filter web...
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY apps/web apps/web
RUN pnpm --filter api build \
 && pnpm --filter api deploy --prod --legacy /prod/api \
 && pnpm --filter web build

FROM node:24-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /prod/api/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
COPY --from=build --chown=node:node /repo/apps/web/dist ./web-dist
COPY --chown=node:node apps/api/docker-entrypoint.sh ./
# La API sirve la SPA desde acá (app.ts, OpcionesApp.webDistDir): a diferencia del deploy con Caddy, en este
# modo SÍ hace falta — nadie más va a servir el index.html.
ENV WEB_DIST_DIR=/app/web-dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://localhost:3000/api/ready').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["sh", "./docker-entrypoint.sh"]
