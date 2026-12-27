FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
WORKDIR /app/_server
COPY src /app/src/
COPY assets /app/assets/
COPY vendor /app/vendor/
COPY index.html style.css app.webmanifest sw.js /app/
COPY _server/*.mjs ./
CMD ["node", "start.mjs"]
