/* 缓存自毁 Service Worker
 * 背景：主站旧的 Dream AI offline shell（scope=/）会把 /yxl/ 下的 API 与静态资源
 * 也缓存下来，导致 YXL 站点长期读到旧相册数据、旧 JS。
 * 这个版本激活后会：清空所有 Cache Storage → 注销自己 → 让所有已打开的页面带
 * 版本参数重新导航，保证每个浏览器只经历一次「自动刷新」。
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        self.clients.claim();
      } catch (e) {
        /* ignore */
      }
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch (e) {
        /* ignore */
      }
      try {
        const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const client of windows) {
          try {
            const url = new URL(client.url);
            url.searchParams.set("_cache_reset", Date.now().toString(36));
            await client.navigate(url.href);
          } catch (e) {
            /* 跨域或不可导航的客户端忽略 */
          }
        }
      } catch (e) {
        /* ignore */
      }
      try {
        await self.registration.unregister();
      } catch (e) {
        /* ignore */
      }
    })()
  );
});

/* 激活后到注销前的极短窗口内：所有请求直接走网络，不再缓存任何东西 */
self.addEventListener("fetch", () => {
  /* 空实现 = 浏览器默认网络请求 */
});
