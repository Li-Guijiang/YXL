"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, ChevronDown, ExternalLink, Search, Shuffle } from "lucide-react";
import { getBookmarks } from "@/app/api";
import type { BookmarkCategory, BookmarkSite } from "@/app/api";

// 后台未添加收藏时展示本站精选，避免页面空置
const FEATURED_BOOKMARKS: BookmarkCategory[] = [
  {
    id: 901, name: "日常工具", icon: "tool", description: "写东西、查资料、做图时会反复打开的站点", sort: 1, created_at: "2026-12-10T00:00:00",
    sites: [
      { id: 1, category_id: 901, name: "腾讯文档", url: "https://docs.qq.com", icon: "", description: "在线协作文档与表格", platforms: ["web"], sort: 1, created_at: "2026-12-10T00:00:00" },
      { id: 2, category_id: 901, name: "MDN Web Docs", url: "https://developer.mozilla.org/zh-CN/", icon: "", description: "前端开发查阅手册", platforms: ["web"], sort: 2, created_at: "2026-12-10T00:00:00" },
      { id: 3, category_id: 901, name: "Canva", url: "https://www.canva.cn", icon: "", description: "快速做封面与海报", platforms: ["web"], sort: 3, created_at: "2026-12-10T00:00:00" },
      { id: 4, category_id: 901, name: "Remove.bg", url: "https://www.remove.bg", icon: "", description: "一键抠图与换背景", platforms: ["web"], sort: 4, created_at: "2026-12-10T00:00:00" },
    ],
  },
  {
    id: 902, name: "灵感与阅读", icon: "spark", description: "发呆、找灵感、顺便看看世界", sort: 2, created_at: "2026-12-10T00:00:00",
    sites: [
      { id: 5, category_id: 902, name: "哔哩哔哩", url: "https://www.bilibili.com", icon: "", description: "视频与学习资料", platforms: ["web"], sort: 1, created_at: "2026-12-10T00:00:00" },
      { id: 6, category_id: 902, name: "豆瓣", url: "https://www.douban.com", icon: "", description: "书影音与小组", platforms: ["web"], sort: 2, created_at: "2026-12-10T00:00:00" },
      { id: 7, category_id: 902, name: "少数派", url: "https://sspai.com", icon: "", description: "效率工具与生活方式", platforms: ["web"], sort: 3, created_at: "2026-12-10T00:00:00" },
      { id: 8, category_id: 902, name: "GitHub", url: "https://github.com", icon: "", description: "代码、项目与开源社区", platforms: ["web"], sort: 4, created_at: "2026-12-10T00:00:00" },
    ],
  },
];

/** 如果有自定义 icon 就用，否则自动获取网站 favicon */
function getIcon(site: BookmarkSite): string {
  if (site.icon) return site.icon;
  try {
    const origin = new URL(site.url).origin;
    return `${origin}/favicon.ico`;
  } catch {
    return "";
  }
}

export default function BookmarkPage() {
  const [data, setData] = useState<BookmarkCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const [spotlight, setSpotlight] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data;
    return data
      .map((cat) => ({
        ...cat,
        sites: cat.sites.filter(
          (s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
        ),
      }))
      .filter((cat) => cat.sites.length > 0);
  }, [data, query]);

  const pickRandom = () => {
    const all = filtered.flatMap((cat) => cat.sites);
    if (!all.length) return;
    const target = all[Math.floor(Math.random() * all.length)];
    setSpotlight(target.id);
    window.setTimeout(() => setSpotlight((cur) => (cur === target.id ? null : cur)), 3200);
  };

  useEffect(() => {
    getBookmarks()
      .then((list) => {
        setIsFeatured(!list?.length);
        setData(list?.length ? list : FEATURED_BOOKMARKS);
      })
      .catch(() => {
        setIsFeatured(true);
        setData(FEATURED_BOOKMARKS);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-12 relative z-10">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-8 md:mb-12"
      >
        <div className="flex items-center gap-3">
          <Bookmark className="w-7 h-7 md:w-8 md:h-8 text-sky-500" />
          <h1 className="text-2xl md:text-3xl font-bold text-slate-800 dark:text-white">
            收藏夹
          </h1>
        </div>
        <p className="text-slate-500 dark:text-slate-400 mt-2 ml-10 md:ml-11 text-sm md:text-base">
          收集常用的好用站点和工具
        </p>
        {isFeatured && !loading && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-2 ml-10 md:ml-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[11px]"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500" /> 后台还没有收藏，先展示本站精选
          </motion.p>
        )}
      </motion.div>

      {/* 搜索与互动 */}
      <div className="mb-8 flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索站点名称或简介..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/40 dark:bg-slate-800/50 border border-white/40 dark:border-white/10 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-sky-400 transition-colors"
          />
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={pickRandom}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 text-white text-sm font-medium shadow-lg shadow-sky-500/20 hover:bg-sky-600"
        >
          <Shuffle className="w-4 h-4" /> 随机逛逛
        </motion.button>
      </div>

      {/* Loading */}
      {loading ? (
        <div className="text-center py-20 text-slate-400">加载中...</div>
      ) : data.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 md:py-24 px-6">
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-3xl bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 flex items-center justify-center shadow-lg mb-5">
            <Bookmark className="w-8 h-8 md:w-10 md:h-10 text-sky-400/80" />
          </div>
          <h2 className="text-base md:text-lg font-bold text-slate-700 dark:text-slate-200 mb-2">
            暂无收藏站点
          </h2>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 text-center max-w-sm leading-relaxed">
            常用网站与工具将按分类整理在这里，可通过管理后台添加。
          </p>
        </div>
      ) : (
        <div className="space-y-10 md:space-y-14">
          {filtered.map((category, catIndex) => {
            const isCollapsed = collapsed.includes(category.id);
            return (
              <motion.section
                layout
                key={category.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: catIndex * 0.1 }}
              >
                {/* Category Header */}
                <div className="flex items-center gap-2.5 mb-4 md:mb-6">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setCollapsed((prev) => prev.includes(category.id) ? prev.filter((id) => id !== category.id) : [...prev, category.id])}
                    className="inline-flex items-center gap-2 group"
                  >
                    <motion.span animate={{ rotate: isCollapsed ? -90 : 0 }} className="text-slate-400 group-hover:text-sky-500">
                      <ChevronDown className="w-4 h-4" />
                    </motion.span>
                    <h2 className="text-lg md:text-xl font-bold text-slate-800 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400">
                      {category.name}
                    </h2>
                    <span className="text-xs text-slate-400 bg-slate-100/50 dark:bg-slate-700/50 px-2 py-0.5 rounded-full">
                      {category.sites.length}
                    </span>
                  </motion.button>
                </div>

                <AnimatePresence initial={false}>
                  {!isCollapsed && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      {category.description && (
                        <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mb-4">
                          {category.description}
                        </p>
                      )}

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "10px" }}>
                        <AnimatePresence mode="popLayout">
                          {category.sites.map((site, siteIndex) => (
                            <motion.a
                              layout
                              key={site.id}
                              href={site.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              initial={{ opacity: 0, y: 10, scale: 0.96 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              transition={{ duration: 0.3, delay: siteIndex * 0.03 }}
                              whileHover={{ y: -3, scale: 1.02 }}
                              className={`group relative flex items-center gap-2.5 p-2.5 rounded-xl bg-white/30 dark:bg-slate-800/30 backdrop-blur-sm border hover:border-sky-200 dark:hover:border-sky-800 transition-colors duration-300 cursor-pointer ${
                                spotlight === site.id ? "border-sky-400 ring-2 ring-sky-400/40 animate-pulse" : "border-transparent"
                              }`}
                            >
                              <div className="shrink-0 w-10 h-10 rounded-lg overflow-hidden bg-slate-100/60 dark:bg-slate-700/40 flex items-center justify-center group-hover:animate-[icon-jelly_2s_ease-in-out]">
                                {getIcon(site) ? (
                                  <img
                                    src={getIcon(site)}
                                    alt={site.name}
                                    className="w-full h-full object-cover"
                                    onError={e => {
                                      const t = e.target as HTMLImageElement;
                                      t.style.display = "none";
                                      const span = t.nextElementSibling as HTMLElement;
                                      if (span) span.style.display = "flex";
                                    }}
                                  />
                                ) : null}
                                <span
                                  className="text-sm font-bold text-sky-500 items-center justify-center"
                                  style={{ display: getIcon(site) ? "none" : "flex" }}
                                >
                                  {site.name[0]}
                                </span>
                              </div>
                              <div className="flex-1 min-w-0">
                                <h3 className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                                  {site.name}
                                </h3>
                                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 line-clamp-1">
                                  {site.description}
                                </p>
                              </div>
                              <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                {site.platforms.slice(0, 2).map(p => (
                                  <span key={p} className="text-[8px] font-medium tracking-wider uppercase text-sky-500/70">{p}</span>
                                ))}
                                <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-500 transition-colors" />
                              </div>
                            </motion.a>
                          ))}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.section>
            );
          })}
          {filtered.length === 0 && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-sm text-slate-400 py-12">
              没有匹配「{query}」的收藏站点
            </motion.p>
          )}
        </div>
      )}
    </div>
  );
}

export const dynamic = "force-dynamic";
