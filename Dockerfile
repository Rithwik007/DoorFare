# DoorFare web app: Node API + built React client + shipped timetables (decision 0026).
FROM node:24-slim
WORKDIR /app
COPY . .
RUN npm ci --ignore-scripts --no-audit --no-fund && npm run build:web && npm prune --omit=dev --ignore-scripts
# The app runs as "node": give it a writable state folder (sessions.db, memory registry). Decision 0034.
RUN mkdir -p data/state && chown -R node:node data
ENV HOST=0.0.0.0 PORT=8787 NODE_ENV=production
EXPOSE 8787
USER node
CMD ["node", "apps/api/src/server.mts"]
