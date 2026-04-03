# ReadLater 🔖

> 把网页收藏真正沉淀成你自己的 Markdown 知识库。

[![Release](https://img.shields.io/github/v/release/chenjingxiong/readlater)](https://github.com/chenjingxiong/readlater/releases)
[![Docker Image](https://github.com/chenjingxiong/readlater/actions/workflows/docker-image.yml/badge.svg)](https://github.com/chenjingxiong/readlater/actions/workflows/docker-image.yml)
[![CI](https://github.com/chenjingxiong/readlater/actions/workflows/ci.yml/badge.svg)](https://github.com/chenjingxiong/readlater/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/chenjingxiong/readlater)](./LICENSE)
[![Node](https://img.shields.io/badge/Node-20+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

ReadLater 是一个「浏览器插件 + 后端服务 + Markdown 文件存储」的个人收藏系统：

- 右键一键保存当前网页文章
- 自动同步知乎 / 今日头条收藏
- 文章内容保存为可迁移的 Markdown 文件
- 元数据进入 SQLite，可筛选、搜索、去重
- 内置 Web 页面，直接像博客一样浏览你的收藏库

## 为什么这个项目值得用

很多“稍后读”工具最后都会把内容锁在平台里。ReadLater 的核心思路很直接：

1. **采集**：浏览器插件负责保存文章与同步收藏
2. **整理**：服务端提取正文、统一转成 Markdown
3. **沉淀**：文件存在你自己的磁盘里，而不是第三方平台
4. **浏览**：通过网页界面继续阅读、搜索和管理

也就是说，它不是一个“云收藏夹”，而是一个能长期积累的个人知识仓库。

## 功能特性

- 📥 **右键保存**：在任意网页右键，直接保存到 ReadLater
- 🧠 **正文提取**：基于 Mozilla Readability 清洗广告、导航和噪音
- 📝 **Markdown 存储**：文章保存为带 Front Matter 的标准 Markdown 文件
- 🔍 **全文搜索**：元数据与内容建立索引，支持快速检索
- 🔄 **收藏同步**：支持知乎、今日头条收藏页自动增量同步
- 🌐 **内置阅读界面**：服务端直接渲染 Markdown，开箱即用
- 🏷️ **标签管理**：给文章打标签，按标签筛选浏览，详情页可直接编辑
- 📌 **队列排序**：支持置顶/重要优先级、未读/已读状态，一键标记
- 📦 **批量导入**：支持浏览器书签 HTML、Pocket CSV、Instapaper CSV
- 🧩 **插件版本发布**：每个 GitHub Release 自动附带浏览器插件压缩包
- 🐳 **Docker 部署**：支持直接拉取 GHCR 镜像运行
- 🚀 **自动发布**：推送到 `main` 或发布版本时自动构建镜像并执行检查

## 架构概览

```text
Chrome / Edge Extension
        │
        ├─ 右键保存文章
        └─ 自动同步收藏页
        │
        ▼
Node.js + Fastify Server
        │
        ├─ Readability 提取正文
        ├─ Turndown 转 Markdown
        ├─ sql.js 保存元数据
        └─ marked.js 渲染 Web 页面
        │
        ├─ /data/articles/*.md
        └─ /data/readlater.db
```

## 快速开始

### 方式一：Docker Compose（推荐，默认使用已发布镜像）

```bash
# 1. 复制配置文件
cp .env.example .env

# 2. 修改 API_KEY（强烈建议）
# 可选：IMAGE_TAG=v0.1.0 固定到某个发布版本

# 3. 拉取镜像并启动
docker compose pull
docker compose up -d

# 4. 查看日志
docker compose logs -f readlater
```

启动后访问：<http://localhost:3000>

默认情况下：
- Markdown 文章和 SQLite 数据库存放在 Docker Volume `readlater_data`
- 容器内部数据目录为 `/data`
- `docker-compose.yml` 默认使用 `ghcr.io/chenjingxiong/readlater:${IMAGE_TAG:-latest}`

如果你想把数据直接映射到本地目录，可以把 `docker-compose.yml` 里的挂载改成：

```yaml
volumes:
  - ./data:/data
```

### 方式二：直接运行镜像

```bash
docker run -d \
  --name readlater \
  -p 3000:3000 \
  -e API_KEY=your-own-secret-key \
  -e ARTICLES_DIR=/data/articles \
  -e DB_PATH=/data/readlater.db \
  -v readlater_data:/data \
  ghcr.io/chenjingxiong/readlater:latest
```

### 方式三：本地开发运行

```bash
cd server
npm install
npm run dev
```

然后访问：<http://localhost:3000>

## 浏览器插件安装

### 方式 A：从 Release 下载

1. 打开 [Releases 页面](https://github.com/chenjingxiong/readlater/releases)
2. 下载当前版本附带的 `readlater-extension-vX.Y.Z.zip`
3. 解压缩到本地任意目录
4. 打开 `chrome://extensions/`
5. 开启**开发者模式**
6. 点击**加载已解压的扩展程序**
7. 选择解压后的插件目录

### 方式 B：直接加载仓库源码

1. 打开 `chrome://extensions/`
2. 开启**开发者模式**
3. 点击**加载已解压的扩展程序**
4. 选择仓库里的 `extension/` 目录

安装后打开插件弹窗，填写：
- 服务器地址：`http://localhost:3000`
- API Key：与你 `.env` 中一致的 `API_KEY`

## 使用方式

### 手动保存网页

- 打开任意文章页面
- 右键点击页面
- 选择 **「📚 保存到 ReadLater」**

### 自动同步收藏

- 打开知乎收藏页 → 自动同步
- 打开今日头条收藏页 → 自动同步

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/articles` | 保存文章（需 API Key） |
| GET | `/api/articles` | 列表 / 搜索 / 标签筛选 / 排序 / 已读过滤 |
| GET | `/api/articles/:id` | 获取文章详情 |
| PATCH | `/api/articles/:id` | 更新标签/优先级/已读状态（需 API Key） |
| DELETE | `/api/articles/:id` | 删除文章（需 API Key） |
| GET | `/api/sources` | 来源统计 |
| GET | `/api/tags` | 所有标签及使用次数 |
| POST | `/api/sync/check` | 批量检查 URL 是否已存在 |
| GET | `/api/sync/exists?url=` | 检查单个 URL 是否已同步 |
| POST | `/api/import/bookmarks` | 导入浏览器书签 HTML（需 API Key） |
| POST | `/api/import/pocket` | 导入 Pocket CSV（需 API Key） |
| POST | `/api/import/instapaper` | 导入 Instapaper CSV（需 API Key） |

### 保存文章示例

```bash
curl -X POST http://localhost:3000/api/articles \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-own-secret-key" \
  -d '{
    "url": "https://example.com/article",
    "title": "文章标题",
    "html_content": "<article>...</article>",
    "source": "知乎",
    "author": "作者名"
  }'
```

## 支持的来源

| 平台 | 收藏同步 | 手动保存 |
|------|----------|----------|
| 知乎 | ✅ | ✅ |
| 今日头条 | ✅ | ✅ |
| 微信公众号 | - | ✅ |
| 通用网页 | - | ✅ |

## 目录结构

```text
ReadLater/
├── .github/
│   └── workflows/
│       ├── ci.yml             # Node 构建检查
│       ├── docker-image.yml   # 自动构建并发布 Docker 镜像
│       └── release.yml        # 自动上传浏览器插件到 GitHub Release
├── docker-compose.yml         # 默认使用 GHCR 镜像的 Compose 部署
├── .env.example               # 环境变量模板
├── LICENSE                    # MIT 许可证
├── extension/                 # Chrome / Edge 扩展
├── server/                    # Node.js + TypeScript 后端
│   ├── Dockerfile
│   ├── src/
│   ├── public/
│   └── articles/              # 本地运行时文章目录
└── ARCHITECTURE.md            # 架构设计文档
```

## 技术栈

- **后端**：Node.js 20 + TypeScript + Fastify
- **正文提取**：Mozilla Readability + JSDOM
- **Markdown 转换**：Turndown + GFM 插件
- **存储**：Markdown 文件 + SQLite（sql.js）
- **渲染**：marked.js + highlight.js
- **插件**：Chrome Extension Manifest V3
- **部署**：Docker / Docker Compose / GitHub Actions / GHCR

## 发布流程

- 推送到 `main`：执行 Node 构建检查，并发布 `latest` Docker 镜像
- 推送 `v*` 标签：
  - 自动发布版本号镜像（例如 `v0.1.0`）
  - 自动把浏览器插件打包为 `readlater-extension-vX.Y.Z.zip`
  - 自动上传到对应的 GitHub Release
- 所有镜像默认发布到 GitHub Container Registry：

```text
ghcr.io/chenjingxiong/readlater
```

## Roadmap

- [x] 右键保存文章
- [x] 知乎收藏自动同步
- [x] 今日头条收藏自动同步
- [x] Docker 部署
- [x] 自动构建 Docker 镜像
- [x] Release 附带浏览器插件安装包
- [x] 标签管理（文章贴标签、按标签筛选）
- [x] 稍后读队列排序（未读/已读状态、置顶/重要优先级）
- [x] 导入浏览器书签 / Pocket / Instapaper

## License

本项目基于 [MIT License](./LICENSE) 开源。
