// content_sync.js - 注入到社交网站，自动提取收藏列表

(function () {
  'use strict';

  const host = location.hostname;

  // 监听来自 background 的触发消息
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'TRIGGER_SYNC') {
      runSync();
    }
  });

  // 页面加载完成后延迟执行（等待SPA渲染）
  if (document.readyState === 'complete') {
    setTimeout(runSync, 3000);
  } else {
    window.addEventListener('load', () => setTimeout(runSync, 3000));
  }

  async function runSync() {
    if (host.includes('zhihu.com')) {
      await syncZhihu();
    } else if (host.includes('toutiao.com')) {
      await syncToutiao();
    }
  }

  // ---- 知乎收藏同步 ----
  async function syncZhihu() {
    // 只在收藏页触发
    if (!location.pathname.includes('/collection') && !location.pathname.includes('/saves')) return;

    console.log('[ReadLater] 检测到知乎收藏页，开始同步...');

    const articles = [];

    // 收集页面上所有文章链接
    const links = document.querySelectorAll('a[href*="/p/"], a[href*="/question/"]');
    const urls = [...new Set([...links].map(a => a.href).filter(u => u.includes('zhihu.com')))];

    if (urls.length === 0) return;

    // 先检查哪些URL需要同步
    const { need_sync } = await chrome.runtime.sendMessage({ type: 'CHECK_URLS', urls });
    if (need_sync.length === 0) {
      console.log('[ReadLater] 知乎收藏已是最新，无需同步');
      return;
    }

    console.log(`[ReadLater] 需要同步 ${need_sync.length} 篇文章`);

    // 逐篇提取内容
    for (const url of need_sync.slice(0, 20)) { // 每次最多处理20篇
      const content = await fetchArticleContent(url);
      if (content) {
        articles.push({ ...content, url, platform: '知乎' });
      }
      await sleep(800);
    }

    if (articles.length > 0) {
      chrome.runtime.sendMessage({ type: 'SAVE_ARTICLES_BATCH', articles, platform: '知乎' });
    }
  }

  // ---- 今日头条收藏同步 ----
  async function syncToutiao() {
    if (!location.search.includes('tab=fav') && !location.pathname.includes('fav')) return;

    console.log('[ReadLater] 检测到头条收藏页，开始同步...');

    // 滚动加载更多
    await autoScroll(5);

    const links = document.querySelectorAll('a[href*="toutiao.com/article"], a[href*="www.toutiao.com/i"]');
    const urls = [...new Set([...links].map(a => a.href))];

    if (urls.length === 0) return;

    const { need_sync } = await chrome.runtime.sendMessage({ type: 'CHECK_URLS', urls });
    if (need_sync.length === 0) return;

    const articles = [];
    for (const url of need_sync.slice(0, 20)) {
      const content = await fetchArticleContent(url);
      if (content) articles.push({ ...content, url });
      await sleep(1000);
    }

    if (articles.length > 0) {
      chrome.runtime.sendMessage({ type: 'SAVE_ARTICLES_BATCH', articles, platform: '今日头条' });
    }
  }

  // 在新标签页提取文章内容（通过iframe方式在当前页提取）
  async function fetchArticleContent(url) {
    return new Promise((resolve) => {
      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;opacity:0;';
      iframe.src = url;
      document.body.appendChild(iframe);

      const timeout = setTimeout(() => {
        document.body.removeChild(iframe);
        resolve(null);
      }, 10000);

      iframe.onload = () => {
        clearTimeout(timeout);
        try {
          const doc = iframe.contentDocument;
          if (!doc) { resolve(null); return; }

          const title = doc.title;

          // 尝试多个选择器提取正文
          const selectors = [
            'article', '.article-content', '.ArticleContent-inner',
            '.article-detail-container .article-content', '.rich_media_content',
            '[role="main"]', 'main .content', '.post-body',
          ];

          let contentEl = null;
          for (const sel of selectors) {
            const el = doc.querySelector(sel);
            if (el && el.innerText.length > 100) { contentEl = el; break; }
          }

          const html_content = contentEl ? contentEl.innerHTML : doc.body.innerHTML;

          // 提取作者
          const authorEl = doc.querySelector('.author-name, .UserLink-link, [rel="author"], .byline');
          const author = authorEl ? authorEl.textContent.trim() : '';

          document.body.removeChild(iframe);
          resolve({ title, html_content, author });
        } catch (e) {
          document.body.removeChild(iframe);
          resolve(null);
        }
      };
    });
  }

  // 自动滚动加载更多内容
  async function autoScroll(times) {
    for (let i = 0; i < times; i++) {
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(1500);
    }
    window.scrollTo(0, 0);
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }
})();
