# Image du front Planif (contexte de build : le dossier frontend/).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx ng build --configuration api-production

FROM nginxinc/nginx-unprivileged:alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY securite.inc /etc/nginx/conf.d/securite.inc
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 8080
