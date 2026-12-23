# DoorFare web app: Node API + built React client + shipped timetables (decision 0026).
FROM node:24-slim
WORKDIR /app
COPY . .
RUN npm ci --ignore-scripts --no-audit --no-fund && npm run build:web && npm prune --omit=dev --ignore-scripts
# Any-town timetable (decisions 0036 and 0037): fetched from pinned, checksummed sources while building,
# because those feeds state no licence and are not kept in this repository. City packs are converted too.
RUN node --max-old-space-size=2000 tools/build-region.mts --fetch && rm -rf data/raw
# The app runs as "node": give it a writable state folder (sessions.db, memory registry). Decision 0034.
RUN mkdir -p data/state && chown -R node:node data
ENV HOST=0.0.0.0 PORT=8787 NODE_ENV=production
EXPOSE 8787
USER node
# The free host has 512 MB in all; timetables sit outside the JavaScript heap (decision 0038).
CMD ["node", "--max-old-space-size=320", "apps/api/src/server.mts"]
