FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm run db:generate
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
RUN npm run build
USER node
EXPOSE 3000
CMD ["npm", "start"]
