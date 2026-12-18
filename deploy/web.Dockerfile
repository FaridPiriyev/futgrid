# Builds the Vite frontend and serves it with nginx.

# Smaller .webp copies of the player and coach photos and club logos (deploy/webp.sh). A stage
# of its own: Docker reuses it until the pictures change, so only the first build pays the
# minute or two the ~15 000 files take.
FROM node:20-alpine AS webp
RUN apk add --no-cache libwebp-tools
WORKDIR /img
COPY futgrid_app/public/images/players images/players
COPY futgrid_app/public/images/coaches images/coaches
COPY futgrid_app/public/logos logos
COPY deploy/webp.sh /webp.sh
RUN sh /webp.sh /img && find /img -type f ! -name '*.webp' -delete

FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY futgrid_app/package.json futgrid_app/package.json
COPY backend/package.json backend/package.json
COPY packages/game-core/package.json packages/game-core/package.json
RUN npm ci --workspace futgrid_app --include-workspace-root
COPY futgrid_app futgrid_app
COPY --from=webp /img/ futgrid_app/public/
ARG VITE_API_URL
ARG VITE_SOCKET_URL
ARG VITE_ADSENSE_CLIENT=""
ARG VITE_ADSENSE_SLOT=""
ENV VITE_API_URL=$VITE_API_URL VITE_SOCKET_URL=$VITE_SOCKET_URL VITE_ADSENSE_CLIENT=$VITE_ADSENSE_CLIENT VITE_ADSENSE_SLOT=$VITE_ADSENSE_SLOT
RUN npm run build --workspace futgrid_app

FROM nginx:1.27-alpine
COPY --from=build /app/futgrid_app/dist /usr/share/nginx/html
