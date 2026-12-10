"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  arrayMove,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BookOpen, Search, Heart, Shuffle, ChevronDown, Sparkles } from "lucide-react";
import { getBookshelf } from "@/app/api/novel/novel-api";
import { Book, proxyCover, encodeBookUrl } from "./_lib/utils";
import LoadingTips from "./_lib/LoadingTips";

let bookshelfCache: { data: Book[]; time: number } | null = null;
const CACHE_TTL = 60_000;

// 阅读服务未启动时展示的本地精选，保证页面始终有可读内容
const FEATURED_BOOKS = [
  { title: "星尘与旧信", author: "写给夜晚", chapters: 128, tag: "治愈", gradient: "from-violet-500 to-indigo-600", quote: "把没说出口的话寄给星星，总有一天会有人签收。", detail: "一封封没有收件地址信，被夜晚的风送到不同人的窗前。读完你会发现，那些没说出口的温柔，其实一直都在。" },
  { title: "海边的第七封信", author: "潮汐编辑部", chapters: 96, tag: "散文", gradient: "from-sky-500 to-cyan-600", quote: "海浪一遍遍退回岸边，是为了把故事讲得更慢一些。", detail: "在海边小城住下的第七天，作者开始给潮水写信。每一篇都很短，却刚好够在发呆的时候读完。" },
  { title: "山野来信", author: "林间邮差", chapters: 64, tag: "旅行", gradient: "from-emerald-500 to-teal-600", quote: "走过的路会变成草地，留在心里的是风。", detail: "沿着山脊走，把遇见的云、溪流和陌生人的一句话都记进信里。适合想在周末出走的人。" },
  { title: "凌晨三点的台灯", author: "未署名", chapters: 42, tag: "随笔", gradient: "from-amber-500 to-orange-600", quote: "所有安静的坚持，都会在某个清晨给出回音。", detail: "写给所有还在熬夜的人：那些没人看见的认真，最终都会变成你自己的光。" },
  { title: "给未来自己的备忘录", author: "时差信箱", chapters: 88, tag: "成长", gradient: "from-rose-500 to-pink-600", quote: "别急着成为大人，先认真做完眼前这件小事。", detail: "把当下的犹豫、期待和小小骄傲都存起来，等某天回头看，会惊讶于自己走了多远。" },
  { title: "代码与玫瑰", author: "凌晨提交者", chapters: 156, tag: "故事", gradient: "from-fuchsia-500 to-purple-600", quote: "逻辑负责抵达，浪漫负责让抵达变得值得。", detail: "一个关于毕业、组队和第一次上线的故事。变量会重命名，但一起熬过的夜不会。" },
];

const FEATURED_TAGS = ["全部", ...Array.from(new Set(FEATURED_BOOKS.map((b) => b.tag)))];


function SortableBookCard({
  book,
  onClick,
}: {
  book: Book;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useSortable({ id: book.bookUrl });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition: isDragging ? "none" : undefined,
    zIndex: isDragging ? 50 : undefined,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-md rounded-2xl border border-slate-200/50 dark:border-slate-700/50 overflow-hidden hover:shadow-2xl hover:scale-[1.02] active:scale-95 transition-all duration-700 cursor-grab active:cursor-grabbing group"
    >
      <div className="p-5">
        <div className="flex gap-4">
          {book.coverUrl || book.customCoverUrl ? (
            <img
              src={proxyCover(book.customCoverUrl || book.coverUrl)}
              alt={book.name}
              width={80}
              height={112}
              className="rounded-lg object-cover flex-shrink-0"
            />
          ) : (
            <div className="w-20 h-28 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-lg flex items-center justify-center flex-shrink-0 p-1">
              <span className="text-white text-xs font-medium text-center leading-tight line-clamp-3">{book.name}</span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white truncate">
              {book.name}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {book.author}
            </p>
            {book.durChapterTitle && (
              <p className="text-xs text-slate-400 mt-2 truncate">
                读到：{book.durChapterTitle}
              </p>
            )}
            {book.totalChapterNum && (
              <p className="text-xs text-sky-500 mt-1">
                共 {book.totalChapterNum} 章
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function NovelPage() {
  const router = useRouter();
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFilter, setSearchFilter] = useState<"all" | "title" | "author">("title");
  const [featuredTag, setFeaturedTag] = useState("全部");
  const [featuredOrder, setFeaturedOrder] = useState(FEATURED_BOOKS.map((_, i) => i));
  const [activeBook, setActiveBook] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem("yxl_featured_favorites") || "[]"); }
    catch { return []; }
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const BOOK_ORDER_KEY = "novel_book_order";

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setBooks((items) => {
        const oldIndex = items.findIndex((b) => b.bookUrl === active.id);
        const newIndex = items.findIndex((b) => b.bookUrl === over.id);
        const newOrder = arrayMove(items, oldIndex, newIndex);
        localStorage.setItem(BOOK_ORDER_KEY, JSON.stringify(newOrder.map((b) => b.bookUrl)));
        return newOrder;
      });
    }
  }, []);

  useEffect(() => {
    const loadBookshelf = async () => {
      if (bookshelfCache && Date.now() - bookshelfCache.time < CACHE_TTL) {
        setBooks(bookshelfCache.data);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const res = await getBookshelf();
        if (res.isSuccess) {
          const bookList: Book[] = res.data;
          bookshelfCache = { data: bookList, time: Date.now() };
          const savedOrder = localStorage.getItem(BOOK_ORDER_KEY);
          if (savedOrder) {
            try {
              const order: string[] = JSON.parse(savedOrder);
              bookList.sort((a, b) => {
                const ia = order.indexOf(a.bookUrl);
                const ib = order.indexOf(b.bookUrl);
                return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
              });
            } catch { /* ignore */ }
          }
          setBooks(bookList);
        } else {
          setError(res.errorMsg || "获取书架失败");
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "网络错误");
      } finally {
        setLoading(false);
      }
    };
    loadBookshelf();
  }, []);

  const goToBook = (book: Book) => {
    router.push(`/novel/${encodeBookUrl(book.bookUrl)}?source=${encodeURIComponent(book.bookSourceUrl || "")}&name=${encodeURIComponent(book.name)}&from=bookshelf`);
  };

  const handleSearch = () => {
    if (!searchQuery.trim()) return;
    router.push(`/novel/search?q=${encodeURIComponent(searchQuery.trim())}&filter=${searchFilter}`);
  };

  const toggleFavorite = (title: string) => {
    setFavorites((prev) => {
      const next = prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title];
      localStorage.setItem("yxl_featured_favorites", JSON.stringify(next));
      return next;
    });
  };

  const shuffleFeatured = () => {
    setFeaturedOrder((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
    setActiveBook(null);
  };

  const featuredVisible = featuredOrder
    .map((i) => FEATURED_BOOKS[i])
    .filter((b) => featuredTag === "全部" || b.tag === featuredTag);

  return (
    <div className="mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-12" style={{ maxWidth: "56rem" }}>
      {loading && <LoadingTips />}

      {error && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="py-10 md:py-14 px-1"
        >
          <div className="flex flex-col items-center text-center mb-8">
            <div className="relative mb-4">
              <div className="w-16 h-16 md:w-20 md:h-20 rounded-3xl bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 flex items-center justify-center shadow-lg">
                <BookOpen className="w-8 h-8 md:w-10 md:h-10 text-indigo-400/70" />
              </div>
              <span className="absolute -right-1 -top-1 w-3 h-3 rounded-full bg-amber-400 animate-ping" />
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] font-medium mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> 阅读服务离线 · 本地精选已开启
            </span>
            <h2 className="text-lg md:text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">
              书架暂时连不上，先读点别的
            </h2>
            <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 max-w-lg leading-relaxed">
              {error}。阅读服务恢复后会自动同步你的真实书架；下面这些是本站为你准备的精选书单。
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 px-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">今日精选 · {featuredVisible.length} 本</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500">{favorites.length} 已收藏</span>
            </div>
            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={shuffleFeatured}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/50 dark:bg-slate-800/60 border border-white/50 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
              >
                <Shuffle className="w-3.5 h-3.5" /> 换一批
              </motion.button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 rounded-full bg-white/50 dark:bg-slate-800/60 border border-white/50 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
              >
                重新连接服务
              </button>
            </div>
          </div>

          <motion.div layout className="flex flex-wrap justify-center gap-2 mb-6">
            {FEATURED_TAGS.map((tag) => (
              <motion.button
                layout
                key={tag}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => setFeaturedTag(tag)}
                className={`px-3 py-1 rounded-full text-[11px] transition-colors ${
                  featuredTag === tag
                    ? "bg-sky-500 text-white shadow-md shadow-sky-500/20"
                    : "bg-white/40 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 hover:text-sky-600"
                }`}
              >
                {tag}
              </motion.button>
            ))}
          </motion.div>

          <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <AnimatePresence mode="popLayout">
              {featuredVisible.map((book, i) => {
                const faved = favorites.includes(book.title);
                const opened = activeBook === book.title;
                return (
                  <motion.div
                    layout
                    key={book.title}
                    initial={{ opacity: 0, y: 16, rotate: -2 }}
                    animate={{ opacity: 1, y: 0, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.35, delay: i * 0.04 }}
                    whileHover={{ y: -4 }}
                    onClick={() => setActiveBook(opened ? null : book.title)}
                    className="group rounded-2xl bg-white/45 dark:bg-slate-800/45 backdrop-blur-md border border-white/40 dark:border-white/10 p-4 hover:shadow-xl transition-shadow cursor-pointer"
                  >
                    <div className="flex gap-3">
                      <motion.div
                        whileHover={{ rotate: -4, scale: 1.06 }}
                        className={`w-16 h-24 rounded-lg bg-gradient-to-br ${book.gradient} shadow-md flex items-center justify-center p-2 flex-shrink-0`}
                      >
                        <span className="text-white text-[11px] font-bold text-center leading-tight line-clamp-4">{book.title}</span>
                      </motion.div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{book.title}</h4>
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 flex-shrink-0">{book.tag}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{book.author}</p>
                        <p className="text-[11px] text-sky-500 mt-1">共 {book.chapters} 章</p>
                        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400 mt-2 line-clamp-3">“{book.quote}”</p>
                        <div className="mt-2 flex items-center gap-2">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 1.4 }}
                            onClick={(e) => { e.stopPropagation(); toggleFavorite(book.title); }}
                            className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 hover:text-rose-500"
                          >
                            <Heart className={`w-3.5 h-3.5 ${faved ? "fill-rose-500 text-rose-500" : ""}`} />
                            {faved ? "已收藏" : "收藏"}
                          </motion.button>
                          <motion.span animate={{ rotate: opened ? 180 : 0 }} className="ml-auto text-slate-400">
                            <ChevronDown className="w-3.5 h-3.5" />
                          </motion.span>
                        </div>
                      </div>
                    </div>
                    <AnimatePresence initial={false}>
                      {opened && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 pt-3 border-t border-slate-300/30 dark:border-white/10">
                            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{book.detail}</p>
                            <p className="mt-2 flex items-center gap-1 text-[10px] text-sky-500">
                              <Sparkles className="w-3 h-3" /> 再次点击卡片可收起
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </motion.div>

          <p className="text-center text-[11px] text-slate-400 mt-6">
            点击卡片展开简介 · 收藏状态保存在本设备 · 换一批会重新排列 · 服务恢复后此处替换为真实书架
          </p>
        </motion.div>
      )}

      {!loading && !error && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-6 text-center">
            我的书架
          </h1>
          <div className="mb-8 max-w-lg mx-auto">
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                placeholder="搜索小说..."
                className="flex-1 px-4 py-2 rounded-xl bg-white/60 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50 text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-sky-400 dark:focus:border-sky-500 transition-colors"
              />
              <button
                type="button"
                onClick={handleSearch}
                className="px-4 py-2 rounded-xl bg-sky-500 text-white hover:bg-sky-600 transition-colors"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 mt-3">
              {([["all", "全部"], ["title", "精准"], ["author", "作者"]] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setSearchFilter(val)}
                  className={`px-4 py-1 rounded-full text-xs font-medium transition-all ${
                    searchFilter === val
                      ? "bg-sky-500 text-white shadow-sm"
                      : "bg-white/50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400 hover:bg-sky-100 dark:hover:bg-sky-900/30 hover:text-sky-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={books.map((b) => b.bookUrl)} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {books.map((book) => (
                  <SortableBookCard
                    key={book.bookUrl}
                    book={book}
                    onClick={() => goToBook(book)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
          {books.length === 0 && (
            <div className="text-center py-20 text-slate-400">
              <BookOpen className="w-16 h-16 mx-auto mb-4 opacity-50" />
              <p>书架空空如也</p>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
