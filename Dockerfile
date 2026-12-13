# Kompass im Container. Familiendaten liegen ausserhalb im Volume /data (siehe .dockerignore: data/ und .env kommen nie ins Image).
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production TZ=Europe/Berlin DATA_DIR=/data PORT=8787 HOST=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY shared ./shared
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8787
USER node
# Zustand fuer docker ps / Neustart-Logik
HEALTHCHECK --interval=60s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# Node fuehrt TypeScript selbst aus (kein tsx noetig)
CMD ["node", "server/index.ts"]
