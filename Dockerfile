# 像素甜心状态屋 · 容器镜像（零依赖，无需 build）
FROM node:20-alpine

WORKDIR /app

# 先拷贝清单与源码（项目无 npm 依赖，跳过 npm install）
COPY package.json server.js ./
COPY public ./public

# 数据目录：独立挂载卷，确保重启/重新部署后状态与留言不丢失
RUN mkdir -p /data && chown -R node:node /data /app
ENV DATA_DIR=/data
ENV NODE_ENV=production

USER node

EXPOSE 3000

# 平台健康检查（Node 20 自带 fetch，不依赖 curl/wget）
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
