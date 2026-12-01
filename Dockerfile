# Production image for the API. Built and run by deploy/compose.yml.

# Install all dependencies and compile TypeScript to build/
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Tests and source maps aren't needed to run the app
RUN node ace build && rm -rf build/tests && find build -name '*.map' -delete

# Only the compiled app and production dependencies
FROM node:24-alpine
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3333
WORKDIR /app
COPY --from=build /app/build ./
RUN npm ci --omit=dev && npm cache clean --force \
    && mkdir -p storage && chown node:node storage
COPY --chmod=755 deploy/start.sh ./start.sh

# Never run as root inside the container
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3333/health/live || exit 1
CMD ["./start.sh"]
