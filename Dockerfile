FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production TZ=Europe/Berlin DATA_DIR=/data PORT=8787
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY server ./server
COPY shared ./shared
COPY tsconfig.json ./
VOLUME /data
EXPOSE 8787
RUN mkdir -p /data && chown node:node /data
USER node
CMD ["npx", "tsx", "server/index.ts"]
