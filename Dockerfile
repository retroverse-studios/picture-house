FROM node:22-alpine
WORKDIR /house
COPY package.json programme.json ./
COPY src src
COPY page page
COPY reels reels
USER node
EXPOSE 8606 8607
CMD ["node", "src/server.mjs"]
