FROM node:22-alpine
WORKDIR /house
COPY --chmod=755 package.json programme.json guide-notes.json ./
COPY --chmod=755 src src
COPY --chmod=755 page page
COPY --chmod=755 reels reels
# Empty until films are dropped in. A folder of your own can be mounted here
RUN mkdir data && chown node data
USER node
EXPOSE 8606 8607
CMD ["node", "src/server.mjs"]
