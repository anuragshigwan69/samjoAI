FROM node:22-slim AS base
WORKDIR /app

# Install dependencies cleanly
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

# Copy source and build frontend bundle
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["npm", "start"]
