FROM node:24-bookworm-slim
WORKDIR /srv
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY app ./app
COPY next.config.mjs tsconfig.json postcss.config.mjs ./
RUN npm run build
COPY api ./api
COPY tests ./tests
COPY db ./db
USER node
CMD ["node","node_modules/next/dist/bin/next","start","-H","0.0.0.0"]
LABEL org.opencontainers.image.source=https://github.com/lakshya85664/ClientSphere
