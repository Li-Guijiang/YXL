# YXL 专属站点 —— 零依赖镜像
# 构建：docker build -t yxl-site .
# 运行：docker run -d -p 8080:8080 -e ADMIN_TOKEN=xxx -v /srv/yxl-data:/app/data yxl-site

FROM node:20-alpine

ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    BASE_PATH=

WORKDIR /app

# 项目无 npm 依赖，只需拷贝源码
COPY package.json ./
COPY server.js ./
COPY public ./public

RUN mkdir -p /app/data && chown -R node:node /app

USER node

EXPOSE 8080
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
