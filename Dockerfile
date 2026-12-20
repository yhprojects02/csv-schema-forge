FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json tsconfig.json tsconfig.test.json vite.config.ts index.html ./
RUN npm install

COPY src ./src
RUN npm run build

FROM nginx:1.27-alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
