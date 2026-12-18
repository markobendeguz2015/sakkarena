FROM node:24-alpine
WORKDIR /app/_server
COPY src /app/src/
COPY assets /app/assets/
COPY vendor /app/vendor/
COPY index.html style.css /app/
COPY _server/*.mjs ./
CMD ["node", "start.mjs"]
