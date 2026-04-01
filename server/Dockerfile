# ===== 构建阶段 =====
FROM node:20-alpine AS builder

WORKDIR /app

# 安装依赖（先复制 package 文件，利用 Docker 缓存层）
COPY package*.json ./
RUN npm ci --include=dev

# 复制源码并编译
COPY tsconfig.json ./
COPY src/ ./src/
RUN npm run build

# ===== 运行阶段 =====
FROM node:20-alpine AS runner

WORKDIR /app

# 安装生产依赖
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# 从构建阶段复制编译产物
COPY --from=builder /app/dist ./dist

# 复制静态资源（Web 展示前端）
COPY public/ ./public/

# 创建持久化数据目录
RUN mkdir -p /data/articles

# 非 root 用户运行（安全）
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
RUN chown -R appuser:appgroup /app /data
USER appuser

# 数据卷（文章 Markdown + SQLite）
VOLUME ["/data"]

EXPOSE 3000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/sources || exit 1

CMD ["node", "dist/index.js"]
