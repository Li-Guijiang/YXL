"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Box,
  Camera,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  MapPin,
  Maximize2,
  Move,
  Orbit,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { MAP_STATS, MAP_TILES, MAP_TRACK, MAP_VIEWBOX } from "./mapData";

const VIEWER_URL =
  "https://lcc-viewer.xgrids.cloud/pub/fe96be35-1fa9-4d08-8706-10352367ef19";

const STATS = [
  { label: "采集日期", value: "2026.05.11", icon: MapPin },
  { label: "建模耗时", value: "10.5 小时", icon: Sparkles },
  { label: "漫游步道", value: "214 米", icon: Move },
  { label: "点云", value: "377 万", icon: Box },
  { label: "高斯点", value: "704 万", icon: Orbit },
  { label: "细节层级", value: "4 级 LOD", icon: Eye },
];

const GALLERY = [
  { src: "/yxl/images/academy/cover.jpg", caption: "玻璃幕墙 · 入口大厅", alt: "入口大厅与玻璃幕墙" },
  { src: "/yxl/images/academy/01-hall.jpg", caption: "长廊 · 学院文化墙", alt: "楼层长廊与学院文化墙" },
  { src: "/yxl/images/academy/02-gallery.jpg", caption: "信息学院 · 展示墙", alt: "信息学院展示墙" },
  { src: "/yxl/images/academy/03-light.jpg", caption: "门洞 · 院外绿意", alt: "门洞外的庭院绿植" },
  { src: "/yxl/images/academy/04-corridor.jpg", caption: "转角 · 安全出口", alt: "楼层转角与安全出口标识" },
  { src: "/yxl/images/academy/06-hall.jpg", caption: "光带 · 八角标识", alt: "大厅光带与八角形标识" },
];

const FACTS = [
  { k: "场景名称", v: "K2 信息学院 3 楼" },
  { k: "扫描设备", v: "其域 K2 手持扫描仪" },
  { k: "采集时间", v: "2026-05-11 22:03" },
  { k: "建模耗时", v: "10 小时 30 分" },
  { k: "模型体积", v: "约 219 MB" },
  { k: "数据格式", v: "XGrids LCC2 · SOG" },
];

function SectionTitle({
  icon: Icon,
  title,
  desc,
}: {
  icon: typeof Box;
  title: string;
  desc?: string;
}) {
  return (
    <div className="mb-4 md:mb-5">
      <h2 className="flex items-center gap-2 text-lg md:text-xl font-bold text-slate-800 dark:text-white">
        <Icon className="w-5 h-5 text-sky-500 dark:text-sky-400" />
        {title}
      </h2>
      {desc && (
        <p className="mt-1.5 text-xs md:text-sm text-slate-500 dark:text-slate-400">
          {desc}
        </p>
      )}
    </div>
  );
}

export default function AcademyPage() {
  const [entered, setEntered] = useState(false);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);

  const mapPath = useMemo(
    () =>
      "M" +
      MAP_TRACK.split(" ")
        .map((p) => p.replace(",", " "))
        .join(" L "),
    []
  );

  const stepLightbox = useCallback((delta: number) => {
    setLightbox((i) => (i === null ? null : (i + delta + GALLERY.length) % GALLERY.length));
  }, []);

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, stepLightbox]);

  const enterFullscreen = useCallback(() => {
    const el = viewerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-12 relative z-10">
      {/* 页头 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-6 md:mb-9"
      >
        <div className="flex items-center gap-3.5">
          <span className="w-12 h-12 md:w-14 md:h-14 shrink-0 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-sky-500/25">
            <Box className="w-6 h-6 md:w-7 md:h-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-800 dark:text-white tracking-tight">
              杨小丽的学院场景
            </h1>
            <p className="mt-1 text-xs md:text-sm text-slate-500 dark:text-slate-400">
              K2 信息学院 3 楼 · 三维实景漫游 · 2026 年 5 月采集
            </p>
          </div>
        </div>
      </motion.div>

      {/* 3D 实景 */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.05 }}
        className="mb-4"
      >
        <div
          ref={viewerRef}
          className="relative overflow-hidden rounded-3xl border border-white/50 dark:border-white/10 bg-slate-900/80 shadow-2xl shadow-slate-900/20 h-[420px] sm:h-[520px] md:h-[600px]"
        >
          {!entered && (
            <>
              <img
                src="/yxl/images/academy/cover.jpg"
                alt="K2 信息学院 3 楼入口大厅"
                className="absolute inset-0 w-full h-full object-cover"
                width={1400}
                height={807}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-slate-900/45" />
              <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium tracking-wider text-white/85 backdrop-blur-md border border-white/20">
                  <Sparkles className="w-3 h-3" /> 3DGS 实景三维
                </span>
                <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white drop-shadow-md">
                  K2 信息学院 3 楼
                </h2>
                <p className="mt-2 max-w-md text-xs sm:text-sm text-white/75 leading-relaxed">
                  704 万个高斯点重建的整层实景，可以自由走动、转身，看看走廊尽头和窗外的院子。
                </p>
                <button
                  onClick={() => setEntered(true)}
                  className="group mt-5 inline-flex items-center gap-2 rounded-full bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/40 transition-all hover:bg-sky-400 hover:shadow-sky-400/50 active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  进入实景漫游
                </button>
                <p className="mt-3 text-[11px] text-white/55">
                  点击后加载三维资源（约 200 MB），建议在 Wi-Fi 下浏览
                </p>
              </div>
            </>
          )}

          {entered && (
            <>
              <iframe
                src={VIEWER_URL}
                title="K2 信息学院 3 楼实景三维漫游"
                className="absolute inset-0 w-full h-full border-0"
                allow="fullscreen; accelerometer; gyroscope; xr-spatial-tracking"
                allowFullScreen
                onLoad={() => setFrameLoaded(true)}
              />
              {!frameLoaded && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 text-white">
                  <Orbit className="w-7 h-7 animate-spin text-sky-400 [animation-duration:2.2s]" />
                  <p className="mt-3 text-sm text-white/80">正在加载三维实景…</p>
                </div>
              )}
            </>
          )}

          {/* 悬浮操作 */}
          <div className="absolute top-3 right-3 flex items-center gap-2">
            {entered && (
              <button
                onClick={enterFullscreen}
                title="全屏"
                aria-label="全屏查看"
                className="rounded-xl bg-black/35 p-2 text-white/85 backdrop-blur-md border border-white/15 transition-colors hover:bg-black/55"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            )}
            <a
              href={VIEWER_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="在新窗口打开"
              aria-label="在新窗口打开三维场景"
              className="rounded-xl bg-black/35 p-2 text-white/85 backdrop-blur-md border border-white/15 transition-colors hover:bg-black/55"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
        <p className="mt-2 px-1 text-[11px] text-slate-400 dark:text-slate-500">
          三维实景由其域实景（XGRIDS）公开分享页提供 · 拖动旋转，滚轮缩放，W/A/S/D 或方向键移动
        </p>
      </motion.div>

      {/* 关键数据 */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.1 }}
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-10 md:mb-14"
      >
        {STATS.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="glass-card px-3 py-3.5 flex flex-col items-center text-center gap-1"
            >
              <Icon className="w-4 h-4 text-sky-500/80 dark:text-sky-400/80" />
              <span className="text-sm md:text-base font-bold text-slate-800 dark:text-white">
                {s.value}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{s.label}</span>
            </div>
          );
        })}
      </motion.div>

      {/* 场景掠影 */}
      <section className="mb-10 md:mb-14">
        <SectionTitle
          icon={Camera}
          title="场景掠影"
          desc="从三维实景里截下的几个瞬间，点开可以看大图"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {GALLERY.map((g, i) => (
            <motion.button
              key={g.src}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.03 * i }}
              onClick={() => setLightbox(i)}
              className="group relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/40 dark:border-white/10 bg-slate-200/60 dark:bg-slate-800/60"
            >
              <img
                src={g.src}
                alt={g.alt}
                width={1400}
                height={807}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent opacity-90" />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-3.5 pb-3">
                <span className="text-xs font-medium text-white/90 drop-shadow">{g.caption}</span>
                <span className="rounded-full bg-white/15 p-1.5 text-white/80 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* 采集轨迹 */}
      <section className="mb-10 md:mb-14">
        <SectionTitle
          icon={MapPin}
          title="采集轨迹"
          desc="扫描仪在这层楼里走过的路线，由 5,987 帧 SLAM 位姿投影而成"
        />
        <div className="glass-card p-4 sm:p-6 md:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-10">
            <div className="lg:w-64 shrink-0">
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
                {[
                  { k: "走过距离", v: `${MAP_STATS.length} 米` },
                  { k: "采集用时", v: "9 分 59 秒" },
                  { k: "位姿帧", v: "5,987 帧" },
                  { k: "采样频率", v: "10 Hz" },
                ].map((row) => (
                  <div key={row.k} className="flex items-baseline justify-between gap-3 border-b border-slate-400/15 dark:border-white/10 pb-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">{row.k}</span>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{row.v}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> 起点
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> 终点
                </span>
              </div>
            </div>
            <div className="flex-1 min-w-0 rounded-2xl bg-slate-50/60 dark:bg-slate-950/35 border border-white/50 dark:border-white/10 p-2 sm:p-3 overflow-hidden">
              <svg
                viewBox={MAP_VIEWBOX}
                className="w-full h-auto text-slate-400 dark:text-slate-500"
                role="img"
                aria-label="K2 信息学院三楼采集轨迹俯视图"
              >
                <defs>
                  <pattern id="academy-map-grid" width="50" height="50" patternUnits="userSpaceOnUse">
                    <path d="M 50 0 L 0 0 0 50" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
                  </pattern>
                  <linearGradient id="academy-map-track" x1="0" y1="0" x2="1" y2="0.3">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="55%" stopColor="#60a5fa" />
                    <stop offset="100%" stopColor="#a78bfa" />
                  </linearGradient>
                </defs>
                <rect width="100%" height="100%" fill="url(#academy-map-grid)" />
                {MAP_TILES.map(([x, y, w, h], i) => (
                  <rect
                    key={i}
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={6}
                    fill="currentColor"
                    fillOpacity={0.06}
                    stroke="currentColor"
                    strokeOpacity={0.18}
                    strokeWidth={1.2}
                  />
                ))}
                <motion.path
                  d={mapPath}
                  fill="none"
                  stroke="url(#academy-map-track)"
                  strokeWidth={3.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 2.4, ease: "easeInOut" }}
                />
                <circle cx={MAP_STATS.start[0]} cy={MAP_STATS.start[1]} r={7} fill="#10b981" stroke="#ffffff" strokeWidth={2.5} />
                <circle cx={MAP_STATS.end[0]} cy={MAP_STATS.end[1]} r={7} fill="#f43f5e" stroke="#ffffff" strokeWidth={2.5} />
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* 关于 */}
      <section>
        <SectionTitle
          icon={Eye}
          title="关于这张三维底片"
          desc="为什么会有一整层楼的三维实景留在这里"
        />
        <div className="grid gap-3 md:gap-4 md:grid-cols-2">
          <div className="glass-card p-5 md:p-6">
            <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
              2026 年 5 月 11 日的晚上，扫描仪沿着 K2 信息学院三楼走了将近十分钟、两百多米，
              把整层楼的灯光、地砖、走廊尽头和窗外的庭院，一起收进了 704 万个高斯点里。
              现在它被搬进这个站点，随时可以点开再逛一遍。
            </p>
            <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
              页面里的三维场景是真实的扫描数据，不是渲染效果图；屏幕里的每一处光斑和地砖接缝，
              都来自那晚走过的路。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {["3DGS 高斯泼溅", "4 级 LOD", "流式加载", "WebGL", "K2 实景扫描"].map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-600 dark:text-sky-300 border border-sky-500/15"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div className="glass-card p-5 md:p-6">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              <Sparkles className="w-4 h-4 text-sky-500" /> 数据档案
            </h3>
            <dl className="space-y-2.5">
              {FACTS.map((f) => (
                <div key={f.k} className="flex items-baseline justify-between gap-4 border-b border-slate-400/15 dark:border-white/10 pb-2 last:border-0 last:pb-0">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{f.k}</dt>
                  <dd className="text-xs font-medium text-slate-700 dark:text-slate-200 text-right">{f.v}</dd>
                </div>
              ))}
            </dl>
            <a
              href={VIEWER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              打开原始分享页 <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
        <p className="mt-4 text-[11px] leading-5 text-slate-400 dark:text-slate-500">
          三维实景数据源自其域实景（XGRIDS）公开分享页，本站仅作杨小丽的个人学院纪念展示；
          题目与排版为本站原创，如有引用请保留出处。
        </p>
      </section>

      {/* 大图查看 */}
      <AnimatePresence>
        {lightbox !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9998] flex flex-col items-center justify-center bg-black/88 p-4 backdrop-blur-md"
            onClick={() => setLightbox(null)}
          >
            <button
              onClick={() => setLightbox(null)}
              aria-label="关闭"
              className="absolute right-4 top-4 rounded-full bg-white/10 p-2.5 text-white/80 transition-colors hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                stepLightbox(-1);
              }}
              aria-label="上一张"
              className="absolute left-3 sm:left-6 rounded-full bg-white/10 p-2.5 text-white/80 transition-colors hover:bg-white/20"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <motion.img
              key={GALLERY[lightbox].src}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.25 }}
              src={GALLERY[lightbox].src}
              alt={GALLERY[lightbox].alt}
              className="max-h-[82vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
            <p className="mt-4 text-sm text-white/80">{GALLERY[lightbox].caption}</p>
            <button
              onClick={(e) => {
                e.stopPropagation();
                stepLightbox(1);
              }}
              aria-label="下一张"
              className="absolute right-3 sm:right-6 rounded-full bg-white/10 p-2.5 text-white/80 transition-colors hover:bg-white/20"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
