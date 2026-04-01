# ReadLater 🔖

> 个人知识收集系统 —— 浏览器插件 + 后端服务 + Markdown展示

用右键菜单保存任意网页文章，自动同步知乎/头条等收藏，所有内容保存为 Markdown，通过美观的网页界面浏览阅读。

## 功能特性

- 📥 **右键保存** - 右键任意页面 → 「保存到 ReadLater」→ 自动提取正文
- 📚 **智能提取** - 基于 Mozilla Readability，自动去除广告/导航/页脚
- 📝 **Markdown存储** - 文章保存为带 Front Matter 的标准 Markdown 文件
- 🔍 **全文搜索** - 内置 SQLite FTS5 全文搜索
- 🔄 **收藏同步** - 自动同步知乎、今日头条等平台的收藏文章（增量）
- 🌐 **网页展示** - 内置美观的 Markdown 渲染展示界面

## 快速开始

### 方式一：Docker 部署（推荐）

```bash
# 1. 复制配置文件
cp .env.example .env
# 按需修改 .env 中的 API_KEY

# 2. 启动服务
docker compose up -d

# 3. 查看日志
docker compose logs -f

# 4. 停止服务
docker compose down
```

浏览器访问 http://localhost:3000 查看文章库

> **数据持久化**：文章和数据库存储在 Docker Volume `readlater_data` 中。
> 如需直接访问文件，修改 `docker-compose.yml` 中的 volume 挂载为本地目录：
> ```yaml
> volumes:
>   - ./data:/data   # 改为本地目录挂载
> ```

---

### 方式二：本地直接运行

```bash
cd server
npm install
npm run dev
```

浏览器访问 http://localhost:3000 查看文章库

### 2. 安装浏览器插件

1. Chrome/Edge 打开 `chrome://extensions/`
2. 开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择 `extension/` 目录
5. 插件图标出现在工具栏

### 3. 配置插件

点击插件图标 → 设置服务器地址（默认 `http://localhost:3000`）→ 设置 API Key（与 `.env` 文件中一致）

### 4. 开始使用

- 浏览任意文章页面 → 右键 → 「📚 保存到 ReadLater」
- 访问知乎/头条收藏页 → 自动触发同步

## 目录结构

```
ReadLater/
├── docker-compose.yml   # Docker 编排配置
├── .env.example         # 环境变量模板
│
├── server/              # 后端（Node.js + TypeScript）
│   ├── Dockerfile       # 镜像构建文件
│   ├── .dockerignore
│   ├── src/
│   │   ├── index.ts     # 主入口
│   │   ├── routes/      # API 路由
│   │   └── services/    # 核心服务
│   └── articles/        # Markdown 文件存储（本地运行时）
│
└── extension/           # Chrome 浏览器插件
    ├── manifest.json
    ├── background.js    # Service Worker
    ├── content_sync.js  # 社交平台收藏同步
    ├── popup.html/js    # 弹窗 UI
    └── icons/
```

## API 文档

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/articles` | 保存文章（需 API Key） |
| GET | `/api/articles` | 列出文章（支持分页/搜索/来源筛选） |
| GET | `/api/articles/:id` | 获取单篇文章 |
| DELETE | `/api/articles/:id` | 删除文章（需 API Key） |
| GET | `/api/sources` | 获取来源分类统计 |
| POST | `/api/sync/check` | 批量检查 URL 是否已同步 |
| GET | `/api/sync/exists?url=` | 检查单个 URL 是否已同步 |

### 保存文章示例

```bash
curl -X POST http://localhost:3000/api/articles \
  -H "Content-Type: application/json" \
  -H "X-API-Key: readlater-secret-key-change-me" \
  -d '{
    "url": "https://example.com/article",
    "title": "文章标题",
    "html_content": "<article>...</article>",
    "source": "知乎",
    "author": "作者名"
  }'
```

## 支持的收藏同步平台

| 平台 | 触发方式 | 状态 |
|------|---------|------|
| 知乎 | 访问收藏页自动触发 | ✅ 支持 |
| 今日头条 | 访问收藏页自动触发 | ✅ 支持 |
| 微信公众号 | 右键手动保存 | ✅ 支持 |
| 通用网页 | 右键手动保存 | ✅ 支持 |

## Markdown 文件格式

```markdown
---
title: "文章标题"
url: "https://..."
source: "知乎"
author: "作者名"
saved_at: "2026-04-01T08:30:00Z"
tags: []
cover: ""
---

# 文章标题

文章正文内容...
```

## 技术栈

- **后端**: Node.js 20 + TypeScript + Fastify + SQLite（sql.js）
- **文章提取**: Mozilla Readability + Turndown（HTML→Markdown）
- **Web展示**: marked.js + highlight.js（服务端渲染）
- **插件**: Chrome Extension MV3（原生JS，无框架依赖）
- **部署**: Docker + docker-compose（多阶段构建，镜像 ~180MB）
