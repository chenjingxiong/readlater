// background.js - Service Worker
// 处理右键菜单、API通信、通知

// ---- 右键菜单 ----
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'save-to-readlater',
    title: '📚 保存到 ReadLater',
    contexts: ['page', 'selection'],
  });
  chrome.contextMenus.create({
    id: 'save-selection',
    title: '📌 保存选中文字到 ReadLater',
    contexts: ['selection'],
  });

  // 设置定时同步（每30分钟检查一次）
  chrome.alarms.create('sync-favorites', { periodInMinutes: 30 });

  console.log('ReadLater 扩展已安装');
});

// 右键菜单点击
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === 'save-to-readlater') {
    // 提取整篇文章
    await extractAndSave(tab);
  } else if (info.menuItemId === 'save-selection' && info.selectionText) {
    // 保存选中文字
    await saveSelection(tab, info.selectionText);
  }
});

// 定时同步
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'sync-favorites') {
    await triggerSyncOnActiveTabs();
  }
});

// ---- 核心函数 ----

async function extractAndSave(tab) {
  const { serverUrl, apiKey } = await getSettings();

  try {
    // 注入 Readability 并提取文章
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractArticleContent,
    });

    const article = results[0]?.result;
    if (!article || !article.content) {
      showNotification('❌ 提取失败', '无法识别该页面的文章内容，可能不是文章页面');
      return;
    }

    // 发送到服务器
    const response = await fetch(`${serverUrl}/api/articles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
      },
      body: JSON.stringify({
        url: tab.url,
        title: article.title || tab.title,
        html_content: article.content,
        author: article.byline,
        source: '手动收藏',
      }),
    });

    if (response.ok) {
      const data = await response.json();
      showNotification('✅ 保存成功', `"${data.article.title}" 已保存到 ReadLater`);
    } else {
      const err = await response.json().catch(() => ({}));
      showNotification('❌ 保存失败', err.error || `服务器错误 ${response.status}`);
    }
  } catch (e) {
    showNotification('❌ 连接失败', `无法连接到 ReadLater 服务器 (${serverUrl})`);
    console.error(e);
  }
}

async function saveSelection(tab, selectedText) {
  const { serverUrl, apiKey } = await getSettings();
  const title = tab.title || '选中内容';

  try {
    const response = await fetch(`${serverUrl}/api/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        url: tab.url,
        title,
        markdown_content: selectedText,
        source: '手动收藏',
      }),
    });

    if (response.ok) {
      showNotification('✅ 已保存选中内容', `来自: ${tab.title}`);
    }
  } catch (e) {
    showNotification('❌ 保存失败', '无法连接到服务器');
  }
}

// 在页面内执行的内容提取函数（注入到页面）
function extractArticleContent() {
  // 直接使用页面DOM进行提取（不依赖外部库）
  const doc = document.cloneNode(true);

  // 尝试找到文章主体
  const selectors = [
    'article',
    '[role="main"]',
    '.article-content',
    '.post-content',
    '.entry-content',
    '#article-content',
    '.ArticleContent-inner', // 知乎
    '.article-detail-container .article-content', // 头条
    '.rich_media_content', // 微信公众号
    'main',
  ];

  let contentEl = null;
  for (const sel of selectors) {
    contentEl = document.querySelector(sel);
    if (contentEl && contentEl.innerText.length > 200) break;
  }

  // 提取作者
  const authorSelectors = ['.author-name', '.UserLink-link', '.byline', '[rel="author"]', '.AuthorInfo-name'];
  let byline = '';
  for (const sel of authorSelectors) {
    const el = document.querySelector(sel);
    if (el) { byline = el.textContent.trim(); break; }
  }

  return {
    title: document.title,
    byline,
    content: contentEl ? contentEl.innerHTML : document.body.innerHTML,
    url: location.href,
  };
}

async function triggerSyncOnActiveTabs() {
  const tabs = await chrome.tabs.query({ url: ['https://www.zhihu.com/*', 'https://www.toutiao.com/*'] });
  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'TRIGGER_SYNC' }).catch(() => {});
    }
  }
}

function showNotification(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon48.png',
    title,
    message,
  });
}

async function getSettings() {
  const result = await chrome.storage.sync.get(['serverUrl', 'apiKey']);
  return {
    serverUrl: result.serverUrl || 'http://localhost:3000',
    apiKey: result.apiKey || 'readlater-secret-key-change-me',
  };
}

// 接收来自 content_sync.js 的消息
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'SAVE_ARTICLES_BATCH') {
    handleBatchSync(msg.articles, msg.platform).then(sendResponse);
    return true; // 保持消息通道
  }
  if (msg.type === 'CHECK_URLS') {
    handleCheckUrls(msg.urls).then(sendResponse);
    return true;
  }
});

async function handleBatchSync(articles, platform) {
  const { serverUrl, apiKey } = await getSettings();
  let saved = 0;

  for (const article of articles) {
    try {
      const resp = await fetch(`${serverUrl}/api/articles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
        body: JSON.stringify({
          url: article.url,
          title: article.title,
          html_content: article.html_content,
          author: article.author,
          source: platform,
        }),
      });
      if (resp.ok) saved++;
      // 避免请求太快
      await sleep(500);
    } catch (e) {
      console.error('同步文章失败:', article.url, e);
    }
  }

  if (saved > 0) {
    showNotification(`✅ ${platform} 同步完成`, `已同步 ${saved} 篇新文章`);
  }
  return { saved };
}

async function handleCheckUrls(urls) {
  const { serverUrl, apiKey } = await getSettings();
  try {
    const resp = await fetch(`${serverUrl}/api/sync/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({ urls }),
    });
    if (resp.ok) return await resp.json();
  } catch (e) {}
  return { need_sync: urls }; // 失败时全部同步
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}
