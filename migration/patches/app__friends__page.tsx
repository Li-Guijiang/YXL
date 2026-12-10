"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Users, ExternalLink, X, Shuffle, Sparkles, Heart } from "lucide-react";
import { getFriendLinks, type FriendLinkItem } from "@/app/api";
import MessageBottle from "@/components/icons/MessageBottle";

// 友链尚未收集时，用精选站点填充漂流瓶
const FEATURED_FRIENDS: FriendLinkItem[] = [
  { id: 901, name: "GitHub", url: "https://github.com", avatar: "", description: "代码与开源的小宇宙，很多灵感从这里出发。", sort: 1, is_approved: true, created_at: "2026-12-10T00:00:00" },
  { id: 902, name: "MDN", url: "https://developer.mozilla.org/zh-CN/", avatar: "", description: "遇到前端问题时的第一站，文档永远写得很认真。", sort: 2, is_approved: true, created_at: "2026-12-10T00:00:00" },
  { id: 903, name: "哔哩哔哩", url: "https://www.bilibili.com", avatar: "", description: "学习、发呆、找灵感，弹幕里藏着另一种热闹。", sort: 3, is_approved: true, created_at: "2026-12-10T00:00:00" },
  { id: 904, name: "少数派", url: "https://sspai.com", avatar: "", description: "关于效率工具和生活方式的一百种认真尝试。", sort: 4, is_approved: true, created_at: "2026-12-10T00:00:00" },
  { id: 905, name: "豆瓣", url: "https://www.douban.com", avatar: "", description: "书影音记录，也记录一些慢慢沉淀的想法。", sort: 5, is_approved: true, created_at: "2026-12-10T00:00:00" },
  { id: 906, name: "腾讯文档", url: "https://docs.qq.com", avatar: "", description: "一起写东西的地方，协作也可以很安静。", sort: 6, is_approved: true, created_at: "2026-12-10T00:00:00" },
  { id: 907, name: "Canva", url: "https://www.canva.cn", avatar: "", description: "把脑子里模糊的画面，快速变成一张海报。", sort: 7, is_approved: true, created_at: "2026-12-10T00:00:00" },
  { id: 908, name: "WorkBuddy", url: "https://www.workbuddy.cn", avatar: "", description: "写代码、查资料、整理想法的随身搭子。", sort: 8, is_approved: true, created_at: "2026-12-10T00:00:00" },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function randomScatter(count: number) {
  const cols = Math.ceil(Math.sqrt(count * 1.6));
  const rows = Math.ceil(count / cols);
  const base: { x: number; y: number; rot: number; scale: number }[] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const bx = (col + 0.5) / cols * 100;
    const by = (row + 0.5) / rows * 100;
    base.push({
      x: Math.max(4, Math.min(96, bx + (Math.random() - 0.5) * (90 / cols))),
      y: Math.max(2, Math.min(98, by + (Math.random() - 0.5) * (60 / rows))),
      rot: (Math.random() - 0.5) * 120,
      scale: 0.8 + Math.random() * 0.4,
    });
  }
  return shuffle(base);
}

export default function FriendsPage() {
  const [friends, setFriends] = useState<FriendLinkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [scatterSeed, setScatterSeed] = useState(0);
  const [greeted, setGreeted] = useState<number[]>([]);
  const [sparkles, setSparkles] = useState<number | null>(null);
  const [active, setActive] = useState<FriendLinkItem | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    getFriendLinks()
      .then((list) => {
        setIsFeatured(!list?.length);
        setFriends(list?.length ? list : FEATURED_FRIENDS);
      })
      .catch(() => {
        setIsFeatured(true);
        setFriends(FEATURED_FRIENDS);
      })
      .finally(() => setLoading(false));
  }, []);

  const positions = useMemo(() => (friends.length ? randomScatter(friends.length) : []), [friends.length, scatterSeed]);

  // 拖拽状态
  const [offsets, setOffsets] = useState<Record<number, { dx: number; dy: number }>>({});
  const dragRef = useRef<{ id: number; startX: number; startY: number; startDx: number; startDy: number; moved: boolean } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const shakeBottles = () => {
    setScatterSeed((n) => n + 1);
    setOffsets({});
  };

  const pickRandom = () => {
    if (!friends.length) return;
    const pick = friends[Math.floor(Math.random() * friends.length)];
    setActive(pick);
    setSparkles(pick.id);
    window.setTimeout(() => setSparkles((cur) => (cur === pick.id ? null : cur)), 1600);
  };

  const greetFriend = () => {
    if (!active) return;
    setGreeted((prev) => (prev.includes(active.id) ? prev : [...prev, active.id]));
    setSparkles(active.id);
    window.setTimeout(() => setSparkles((cur) => (cur === active.id ? null : cur)), 1600);
  };

  const handleMouseDown = useCallback((e: React.MouseEvent, id: number) => {
    const cur = offsets[id] || { dx: 0, dy: 0 };
    dragRef.current = { id, startX: e.clientX, startY: e.clientY, startDx: cur.dx, startDy: cur.dy, moved: false };
    e.preventDefault();
  }, [offsets]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const d = dragRef.current;
    if (!d || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = d.startDx + (e.clientX - d.startX) / rect.width * 100;
    const dy = d.startDy + (e.clientY - d.startY) / rect.height * 100;
    if (Math.abs(e.clientX - d.startX) > 3 || Math.abs(e.clientY - d.startY) > 3) d.moved = true;
    setOffsets(prev => ({ ...prev, [d.id]: { dx, dy } }));
  }, []);

  const wasDragged = useRef(false);
  const handleMouseUp = useCallback(() => {
    wasDragged.current = dragRef.current?.moved ?? false;
    dragRef.current = null;
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-12">
      {/* 页头 - 始终渲染 */}
      <div className="mb-5 md:mb-10">
        <div className="flex items-center gap-2 md:gap-3 mb-1 md:mb-2">
          <Users className="w-5 h-5 md:w-7 md:h-7 text-sky-500" />
          <h1 className="text-xl md:text-3xl font-bold text-slate-800 dark:text-slate-100">友链</h1>
        </div>
        <p className="text-sm md:text-base text-slate-500 dark:text-slate-400 ml-7 md:ml-10">
          {loading
            ? "漂流瓶 · 每一封信笺都来自远方的朋友"
            : isFeatured
              ? `漂流瓶 · ${friends.length} 个精选站点，先在这里陪你`
              : `漂流瓶 · 来自远方的 ${friends.length} 个朋友`}
        </p>
        <div className="mt-3 ml-7 md:ml-10 flex flex-wrap gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={shakeBottles}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/50 dark:bg-slate-800/60 border border-white/50 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5" /> 摇晃瓶子
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={pickRandom}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500 text-white text-xs shadow-md shadow-sky-500/20 hover:bg-sky-600"
          >
            <Sparkles className="w-3.5 h-3.5" /> 拾起一瓶
          </motion.button>
          {greeted.length > 0 && (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-500/10 text-rose-500 text-xs">
              <Heart className="w-3.5 h-3.5 fill-rose-500" /> 已打招呼 {greeted.length}
            </span>
          )}
        </div>
      </div>

      {/* 散落区域 - 固定高度 */}
      <div ref={containerRef} className="relative select-none" style={{ height: isMobile ? "400px" : "700px" }} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="w-6 h-6 md:w-8 md:h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : friends.length ? (
          friends.map((friend, i) => {
            const pos = positions[i];
            const off = offsets[friend.id] || { dx: 0, dy: 0 };
            const bottleSize = isMobile ? Math.round(48 * pos.scale) : Math.round(68 * pos.scale);
            const floatDur = 3.2 + (i % 5) * 0.6;

            return (
              <div
                key={friend.id}
                className="absolute cursor-grab active:cursor-grabbing group -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${pos.x + off.dx}%`,
                  top: `${pos.y + off.dy}%`,
                  "--rot": `${pos.rot}deg`,
                  transform: `rotate(${pos.rot}deg)`,
                  animation: `bottle-float ${floatDur}s ease-in-out ${i * 0.47}s infinite, bottle-fade-in 0.5s ease-out ${i * 0.06}s both`,
                  zIndex: 10 + i,
                } as React.CSSProperties}
                onMouseDown={(e) => handleMouseDown(e, friend.id)}
                onClick={() => { if (!wasDragged.current) setActive(friend); }}
              >
                <div className="relative transition-transform duration-300 group-hover:scale-110">
                  <MessageBottle size={bottleSize} />
                  {sparkles === friend.id && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <motion.div
                        initial={{ scale: 0.4, opacity: 1 }}
                        animate={{ scale: 2.2, opacity: 0 }}
                        transition={{ duration: 1.2 }}
                        className="absolute w-14 h-14 rounded-full border-2 border-sky-400"
                      />
                      <Sparkles className="w-7 h-7 text-amber-400 animate-spin" />
                    </div>
                  )}
                  <div className="absolute -bottom-4 md:-bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
                    <span className="px-2 py-0.5 md:px-3 md:py-1 rounded-full bg-white/80 dark:bg-slate-800/80 backdrop-blur-md text-[10px] md:text-xs font-bold text-slate-700 dark:text-slate-200 shadow-lg border border-white/40 dark:border-white/10">
                      {friend.name}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="flex flex-col items-center justify-center h-full px-6 text-center">
            <div className="w-16 h-16 md:w-20 md:h-20 rounded-3xl bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 flex items-center justify-center shadow-lg mb-5">
              <Users className="w-8 h-8 md:w-10 md:h-10 text-sky-400/80" />
            </div>
            <h2 className="text-base md:text-lg font-bold text-slate-700 dark:text-slate-200 mb-2">
              暂无友链
            </h2>
            <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
              漂流瓶还没有收到信笺。欢迎交换友链，让这里多一些来自远方的问候。
            </p>
          </div>
        )}
      </div>

      {/* 提示 - 始终渲染 */}
      <p className="text-center text-[10px] md:text-xs text-slate-400 mt-4 md:mt-6">
        点击漂流瓶查看站点详情 · {isFeatured ? "这里先放精选站点，欢迎交换友链" : "欢迎交换友链"}
      </p>

      {/* 详情弹窗 */}
      <AnimatePresence>
        {active && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={() => setActive(null)}
          >
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="relative w-full max-w-xs rounded-2xl md:rounded-3xl bg-white/70 dark:bg-slate-800/80 backdrop-blur-2xl border border-white/50 dark:border-white/10 shadow-2xl p-5 md:p-8 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                title="关闭"
                onClick={() => setActive(null)}
                className="absolute top-3 right-3 md:top-4 md:right-4 w-6 h-6 md:w-7 md:h-7 rounded-full bg-white/50 dark:bg-slate-700/50 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              >
                <X className="w-3 h-3 md:w-3.5 md:h-3.5" />
              </button>

              {/* 头像 */}
              <div className="flex justify-center mb-3 md:mb-4">
                <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-gradient-to-tr from-sky-400 via-indigo-400 to-purple-400 p-[3px] shadow-xl">
                  {active.avatar ? (
                    <img
                      src={active.avatar}
                      alt={active.name}
                      className="w-full h-full rounded-full object-cover bg-white dark:bg-slate-800"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-xl md:text-2xl font-bold">
                      {active.name[0]}
                    </div>
                  )}
                </div>
              </div>

              <h2 className="text-base md:text-lg font-bold text-slate-800 dark:text-white mb-1.5 md:mb-2">
                {active.name}
              </h2>
              <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-4 md:mb-6">
                {active.description || "这个朋友很懒，没有留下描述~"}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={greetFriend}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 md:px-5 md:py-2.5 rounded-full text-xs md:text-sm font-medium transition-colors ${
                    greeted.includes(active.id)
                      ? "bg-rose-500 text-white"
                      : "bg-white/60 dark:bg-slate-700/60 text-slate-600 dark:text-slate-200 hover:text-rose-500"
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 md:w-4 md:h-4 ${greeted.includes(active.id) ? "fill-white" : ""}`} />
                  {greeted.includes(active.id) ? "已打招呼" : "打个招呼"}
                </motion.button>
                <a
                  href={active.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 md:gap-2 px-4 py-2 md:px-6 md:py-2.5 rounded-full bg-sky-500 text-white text-xs md:text-sm font-medium hover:bg-sky-600 transition-colors shadow-lg shadow-sky-500/20"
                >
                  <ExternalLink className="w-3.5 h-3.5 md:w-4 md:h-4" />
                  访问主页
                </a>
              </div>
              {greeted.includes(active.id) && (
                <motion.p
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-3 text-[11px] text-rose-500"
                >
                  已把一句问候放进瓶子里，漂向 {active.name}
                </motion.p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        @keyframes bottle-float {
          0%, 100% { transform: translateY(0) rotate(var(--rot)); }
          25% { transform: translateY(-8px) rotate(calc(var(--rot) + 1deg)); }
          75% { transform: translateY(5px) rotate(calc(var(--rot) - 1deg)); }
        }
        @keyframes bottle-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
    </div>
  );
}

export const dynamic = "force-dynamic";
