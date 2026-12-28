FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=2567 DB_FILE=/data/afterhours.db
COPY --from=build /app /app
VOLUME /data
EXPOSE 2567
CMD ["npm", "start"]
