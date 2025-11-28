FROM node:20-alpine

WORKDIR /app

COPY bridge/package.json ./package.json
RUN npm install

COPY bridge/index.mjs ./index.mjs

EXPOSE 8001

CMD ["node", "index.mjs"]
