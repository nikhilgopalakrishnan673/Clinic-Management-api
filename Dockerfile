FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run migrate && node src/server.js"]
