FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js db.js pools.js dispatch.js ./
COPY public ./public

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/data/campuspool.db \
    SIM_SPEED=60 \
    POOL_WINDOW_SECONDS=180 \
    SAMPLE_POOL_WINDOW_SECONDS=1800

VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
