FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared shared
COPY server server
COPY client client
RUN npm ci && npm run build -w client
ENV PORT=8787 NODE_ENV=production
EXPOSE 8787
CMD ["npm", "start"]
