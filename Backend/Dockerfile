FROM node:24-slim
WORKDIR /app
COPY package.json ./
COPY src ./src
RUN mkdir /data && chown node /data
ENV DB_PATH=/data/uc.sqlite PORT=8080
USER node
EXPOSE 8080
CMD ["node", "src/server.mjs"]
