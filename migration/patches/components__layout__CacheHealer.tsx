"use client";

import { useEffect } from "react";

const RELOAD_KEY = "yxl_auto_reload_at";

/**
 * 旧页面 / 旧 chunk 自愈：
 * 1. 部署后旧 HTML 引用的 chunk 已被替换时，浏览器会抛 ChunkLoadError 或脚本加载错误 → 自动刷新一次；
 * 2. 从 bfcache 恢复（浏览器后退/前进）时广播 yxl:resume，页面收到后重新同步数据。
 * 60 秒内只允许自动刷新一次，避免异常时无限刷新。
 */
export default function CacheHealer() {
  useEffect(() => {
    // 主站历史 Service Worker（scope=/）曾把 /yxl 的接口与静态资源也缓存，
    // 这里主动注销并清空 Cache Storage，避免再被旧数据污染。
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister().catch(() => false))))
        .catch(() => undefined);
    }
    if (typeof window !== "undefined" && "caches" in window) {
      window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false))))
        .catch(() => undefined);
    }

    const reloadOnce = () => {
      try {
        const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
        if (Date.now() - last < 60_000) return;
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      } catch {
        /* sessionStorage 不可用时仍然刷新一次 */
      }
      window.location.reload();
    };

    const isChunkError = (message: string) =>
      /Loading chunk|ChunkLoadError|Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Loading CSS chunk/i.test(
        message || ""
      );

    const onError = (event: ErrorEvent) => {
      const msg = event?.message || (event?.error && String((event.error as Error).message)) || "";
      if (isChunkError(msg)) reloadOnce();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event?.reason as { name?: string; message?: string } | string | undefined;
      const msg = typeof reason === "string" ? reason : `${reason?.name || ""} ${reason?.message || ""}`;
      if (isChunkError(msg)) reloadOnce();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.dispatchEvent(new CustomEvent("yxl:resume"));
    };

    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  return null;
}
