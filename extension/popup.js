// popup.js

let serverUrl = 'http://localhost:3000';
let apiKey = 'readlater-secret-key-change-me';

// 加载设置
async function loadSettings() {
  const result = await chrome.storage.sync.get(['serverUrl', 'apiKey']);
  serverUrl = result.serverUrl || 'http://localhost:3000';
  apiKey = result.apiKey || 'readlater-secret-key-change-me';
  document.getElementById('serverUrl').value = serverUrl;
  document.getElementById('apiKey').value = apiKey;
}

// 检查服务器连接
async function checkConnection() {
  const dot = document.getElementById('statusDot');
  const text = document.getElementById('statusText');
  try {
    const resp = await fetch(`${serverUrl}/api/sources`, { signal: AbortSignal.timeout(3000) });
    if (resp.ok) {
      dot.className = 'status-dot online';
      text.textContent = '服务器已连接';
      const sources = await resp.json();
      document.getElementById('sourceCount').textContent = sources.length;
      return true;
    }
  } catch (e) {}
  dot.className = 'status-dot offline';
  text.textContent = '无法连接到服务器';
  return false;
}

// 获取文章总数
async function loadStats() {
  try {
    const resp = await fetch(`${serverUrl}/api/articles?page_size=1`);
    if (resp.ok) {
      const data = await resp.json();
      document.getElementById('totalCount').textContent = data.total || 0;
    }
  } catch (e) {}
}

// 保存当前页文章
document.getElementById('saveBtn').addEventListener('click', async () => {
  const btn = document.getElementById('saveBtn');
  btn.disabled = true;
  btn.textContent = '⏳ 提取中...';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // 注入提取脚本
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const selectors = [
          'article', '[role="main"]', '.article-content', '.post-content',
          '.entry-content', '#article-content', '.ArticleContent-inner',
          '.article-detail-container .article-content', '.rich_media_content', 'main',
        ];
        let el = null;
        for (const s of selectors) {
          const found = document.querySelector(s);
          if (found && found.innerText.length > 200) { el = found; break; }
        }
        const authorEl = document.querySelector('.author-name, .UserLink-link, [rel="author"], .byline');
        return {
          title: document.title,
          html: el ? el.innerHTML : document.body.innerHTML,
          author: authorEl ? authorEl.textContent.trim() : '',
          url: location.href,
        };
      },
    });

    const data = results[0]?.result;
    if (!data?.html) {
      showToast('❌ 无法提取内容');
      return;
    }

    const resp = await fetch(`${serverUrl}/api/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        url: data.url,
        title: data.title,
        html_content: data.html,
        author: data.author,
        source: '手动收藏',
      }),
    });

    if (resp.ok) {
      showToast('✅ 文章已保存！');
      await loadStats();
    } else {
      const err = await resp.json().catch(() => ({}));
      showToast('❌ ' + (err.error || '保存失败'));
    }
  } catch (e) {
    showToast('❌ 操作失败: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '📥 保存当前页面文章';
  }
});

// 打开文章库
document.getElementById('openLibBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: `${serverUrl}/articles` });
});

// 立即同步收藏
document.getElementById('syncNowBtn').addEventListener('click', async (e) => {
  e.preventDefault();
  showToast('🔄 正在同步收藏...');
  // 查找知乎/头条标签页并触发同步
  const tabs = await chrome.tabs.query({ url: ['https://www.zhihu.com/*', 'https://www.toutiao.com/*'] });
  if (tabs.length === 0) {
    showToast('💡 请先打开知乎或头条收藏页');
    return;
  }
  for (const tab of tabs) {
    chrome.tabs.sendMessage(tab.id, { type: 'TRIGGER_SYNC' });
  }
  showToast(`⏳ 已触发 ${tabs.length} 个标签页同步`);
});

// 保存设置
document.getElementById('saveSettings').addEventListener('click', async () => {
  const newUrl = document.getElementById('serverUrl').value.trim().replace(/\/$/, '');
  const newKey = document.getElementById('apiKey').value.trim();
  await chrome.storage.sync.set({ serverUrl: newUrl, apiKey: newKey });
  serverUrl = newUrl;
  apiKey = newKey;
  showToast('✅ 设置已保存');
  await checkConnection();
  await loadStats();
});

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3000);
}

// 初始化
(async () => {
  await loadSettings();
  await checkConnection();
  await loadStats();
})();
