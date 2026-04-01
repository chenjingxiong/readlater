# ReadLater - 系统架构设计文档

> 个人知识收集与阅读系统 —— 浏览器插件 + 后端服务 + Markdown展示

---

## 一、项目概述

**目标**：构建一个"稍后阅读"知识管理系统，支持：
1. 浏览器右键菜单 → 提取页面文章内容 → 发送到服务器 → 保存为 Markdown
2. 自动同步社交网站收藏（知乎、今日头条等）
3. 服务器端 Markdown 渲染展示网站，支持搜索与分类浏览

---

## 二、系统架构总览

```
┌─────────────────────────────────────────────────────────┐
│                     用户侧（Browser）                    │
│                                                         │
│  ┌─────────────────┐    ┌──────────────────────────┐    │
│  │   浏览器插件     │    │  收藏同步模块（后台）     │    │
│  │  (Chrome/Edge)  │    │  知乎/头条/微博...        │    │
│  │                 │    │  定时轮询 + 增量同步      │    │
│  │ ① 右键提取文章  │    │  ③ 监测新收藏 → 提取    │    │
│  │ ② 发送到服务器  │    │  ④ 发送到服务器          │    │
│  └────────┬────────┘    └────────────┬─────────────┘    │
└───────────┼─────────────────────────┼────────────────────┘
            │  HTTPS API               │ HTTPS API
            ▼                          ▼
┌─────────────────────────────────────────────────────────┐
│                   后端服务器（Node.js）                   │
│                                                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │  REST API    │  │  Markdown    │  │  Web 展示    │  │
│  │  接收文章    │  │  存储引擎    │  │  前端服务    │  │
│  │  /api/save  │→ │  文件系统    │→ │  自建渲染    │  │
│  │  /api/sync  │  │  + 元数据DB  │  │  marked.js   │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  │
│                                                         │
│  文件结构:                                               │
│  articles/                                              │
│  ├── 知乎/2024-04-01-文章标题.md                         │
│  ├── 头条/2024-04-01-文章标题.md                         │
│  └── 手动收藏/2024-04-01-文章标题.md                     │
└─────────────────────────────────────────────────────────┘
```

---

## 三、技术选型

### 后端服务器
| 组件 | 选型 | 理由 |
|------|------|------|
| 运行时 | **Node.js 20 + TypeScript** | 生态好，异步IO强 |
| Web框架 | **Fastify** | 比Express快3倍，内置Schema验证 |
| 数据库 | **SQLite (better-sqlite3)** | 零依赖，文件型，个人项目够用 |
| Markdown存储 | **本地文件系统** | 直接可读可编辑，便于Git管理 |
| HTML→MD转换 | **Turndown** | 最成熟的HTML转Markdown库 |
| 文章提取 | **Readability.js (Mozilla)** | Firefox阅读模式同款，效果极佳 |
| MD渲染展示 | **自建(marked.js + highlight.js)** | 灵活可控，无额外构建步骤 |
| 认证 | **JWT + API Key** | 简单可靠 |

### 浏览器插件
| 组件 | 选型 | 理由 |
|------|------|------|
| 框架 | **Chrome Extension MV3** | 支持Chrome/Edge/Brave |
| 内容提取 | **@mozilla/readability** | 与后端统一，效果最佳 |
| UI | **原生JS** (弹窗简洁) | 轻量，无需打包 |
| 右键菜单 | **chrome.contextMenus API** | 原生支持 |

---

## 四、目录结构

```
ReadLater/
├── server/                    # 后端服务
│   ├── src/
│   │   ├── index.ts           # 入口
│   │   ├── routes/
│   │   │   ├── articles.ts    # 文章增删查
│   │   │   └── sync.ts        # 同步接口
│   │   ├── services/
│   │   │   ├── extractor.ts   # HTML→Markdown
│   │   │   ├── storage.ts     # 文件存储
│   │   │   └── db.ts          # SQLite元数据
│   │   └── middleware/
│   │       └── auth.ts        # API Key验证
│   ├── articles/              # Markdown文件存储
│   ├── public/                # Web展示静态文件
│   ├── package.json
│   └── tsconfig.json
│
├── extension/                 # 浏览器插件
│   ├── manifest.json
│   ├── background.js          # Service Worker
│   ├── content.js             # 页面内容提取
│   ├── popup.html/js          # 弹窗UI
│   └── icons/
│
└── README.md
```

---

## 五、核心 API 设计

```
POST /api/articles          # 保存文章
  Body: { url, title, content(html), source, tags? }
  Response: { id, filepath }

GET  /api/articles          # 列出文章
  Query: ?source=知乎&page=1&q=搜索词

GET  /api/articles/:id      # 获取单篇（返回渲染后HTML）

DELETE /api/articles/:id    # 删除

POST /api/sync/check        # 插件上报收藏列表，服务器返回需同步的
  Body: { platform, urls[] }
  Response: { need_sync: urls[] }

POST /api/sync/article      # 同步单篇文章内容
  Body: { url, title, html_content, platform }
```

---

## 六、Markdown 文件格式

每篇文章保存为带 Front Matter 的 Markdown：

```markdown
---
title: "文章标题"
url: "https://..."
source: "知乎"
author: "作者名"
saved_at: "2026-04-01T08:30:00Z"
tags: ["技术", "AI"]
cover: "https://图片url"
---

# 文章标题

文章正文内容（Markdown格式）...
```

---

## 七、浏览器插件工作流

```
用户右键选择"保存到 ReadLater"
       ↓
content.js 注入页面
       ↓
调用 Readability 提取文章正文
（只保留标题、作者、正文、图片）
       ↓
转为 HTML 发送给 background.js
       ↓
background.js 调用服务器 API
POST http://localhost:3000/api/articles
       ↓
显示保存成功通知
```

---

## 八、社交平台收藏同步方案

### 插件实时监听（推荐方案）
- 用户访问知乎/头条收藏页时，插件自动检测
- 提取所有收藏文章URL列表
- 与服务器已同步列表对比，找出新增
- 逐篇提取内容并发送服务器

### 支持平台
| 平台 | 收藏页URL | 提取方式 |
|------|----------|---------|
| 知乎 | zhihu.com/collection | API + DOM |
| 今日头条 | toutiao.com/c/user/...?tab=fav | DOM |
| 微信公众号 | mp.weixin.qq.com | DOM |
| 通用网页 | 任意 | Readability |

---

## 九、开发阶段规划

| 阶段 | 内容 |
|------|------|
| **Phase 1** | 后端核心：API + 文章存储 + Markdown转换 |
| **Phase 2** | 浏览器插件：右键菜单 + 内容提取 + 发送 |
| **Phase 3** | Web展示：文章列表 + Markdown渲染 + 搜索 |
| **Phase 4** | 知乎/头条收藏同步 |
| **Phase 5** | 自动增量同步 + 去重 |

---

*文档版本：v1.0 | 创建时间：2026-04-01*
