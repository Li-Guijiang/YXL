"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Gamepad2,
  Heart,
  Loader2,
  MessageCircleHeart,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import DevMascot from "@/components/developer/DevMascot";
import { developer, gameProject } from "@/data/developer";
import { useToast } from "@/components/providers/ToastProvider";
import {
  createNoticeMessage,
  getNoticeMessages,
  type NoticeMessage,
} from "@/app/api/notice";

/** 本次浏览会话只自动弹出一次；关闭后同标签页内不再打扰 */
const NOTICE_KEY = "yxl-dev-notice-session-v2";
const NICK_KEY = "yxl-notice-nickname";
const MAX_LEN = 120;

const ORANGE = "#F08A6B";
const INK = "#4A3A33";

const LINES = [
  `喵～欢迎来到杨小丽的专属站点！我是这里的开发者，${developer.nickname}。`,
  "偷偷告诉你一个企划：我正把这里的一部分，做成一款可以玩的剧情 RPG 小游戏——代号 PROJECT YXL-01。",
  "你会重走学院的走廊，在光斑和地砖之间捡起被遗忘的记忆碎片，把它们拼成一个完整的故事。",
  "游戏还在企划中，名字先保密。想第一时间玩到的话——先记住这个站点，或者给公告留句话，我都会看到。",
];

/** 确定性装饰，避免 SSR/CSR 差异 */
const PETALS = [
  { left: "6%", delay: "0s", duration: "11s", size: 10, rotate: 18, color: "#FFC9C9" },
  { left: "19%", delay: "3.2s", duration: "13s", size: 7, rotate: -12, color: "#FFD8C2" },
  { left: "33%", delay: "1.4s", duration: "10s", size: 9, rotate: 30, color: "#FFB3C7" },
  { left: "48%", delay: "5.1s", duration: "14s", size: 6, rotate: 8, color: "#FFD8C2" },
  { left: "62%", delay: "2.2s", duration: "12s", size: 11, rotate: -24, color: "#FFC9C9" },
  { left: "76%", delay: "6.6s", duration: "15s", size: 8, rotate: 14, color: "#FFE0C4" },
  { left: "88%", delay: "4.2s", duration: "12s", size: 6, rotate: -8, color: "#FFB3C7" },
  { left: "94%", delay: "7.4s", duration: "13s", size: 7, rotate: 24, color: "#FFD8C2" },
];

const STARS = [
  { left: "14%", top: "15%", size: 3, delay: "0s" },
  { left: "26%", top: "8%", size: 2, delay: "1.1s" },
  { left: "39%", top: "19%", size: 2.5, delay: "2.3s" },
  { left: "52%", top: "11%", size: 3, delay: "0.6s" },
  { left: "63%", top: "23%", size: 2, delay: "3.1s" },
  { left: "74%", top: "9%", size: 2.5, delay: "1.7s" },
  { left: "86%", top: "18%", size: 2, delay: "2.8s" },
  { left: "31%", top: "28%", size: 2, delay: "4.1s" },
  { left: "57%", top: "31%", size: 1.8, delay: "5.2s" },
];

const BURST = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  x: (i % 7) * 34 - 100,
  y: -30 - (i % 5) * 22,
  rotate: (i * 47) % 360,
  delay: (i % 7) * 0.035,
  color: ["#FFC9C9", "#FFD8C2", "#FFB3C7", "#FFE3AE", "#8BE3C3"][i % 5],
}));

const AVATAR_GRADIENTS = [
  "linear-gradient(135deg,#F6A877,#E77C5C)",
  "linear-gradient(135deg,#7FD8C4,#4FBFA8)",
  "linear-gradient(135deg,#9FB6FF,#6B8AF4)",
  "linear-gradient(135deg,#F7C8E0,#EE8FBE)",
  "linear-gradient(135deg,#FFD36B,#F0A34A)",
  "linear-gradient(135deg,#C6B2FF,#9B7DF0)",
];

function avatarGradient(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) % 997;
  return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length];
}

function formatTime(raw: string) {
  const t = new Date(raw);
  if (Number.isNaN(t.getTime())) return "";
  const diff = Date.now() - t.getTime();
  if (diff < 60_000) return "刚刚";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  return `${t.getMonth() + 1} 月 ${t.getDate()} 日`;
}

export default function DeveloperAnnouncement() {
  const pathname = usePathname();
  const router = useRouter();
  const { addToast } = useToast();
  const reduced = useReducedMotion();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [typedCount, setTypedCount] = useState(0);

  const [messages, setMessages] = useState<NoticeMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [posting, setPosting] = useState(false);
  const [nickname, setNickname] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [sentId, setSentId] = useState<number | null>(null);

  const touchStart = useRef<number | null>(null);
  const contentRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const line = LINES[step] ?? "";
  const typing = typedCount < line.length;
  const isLast = step === LINES.length - 1;
  const displayText = useMemo(() => line.slice(0, typedCount), [line, typedCount]);
  const count = messages.length;

  const remember = useCallback(() => {
    try {
      sessionStorage.setItem(NOTICE_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  const close = useCallback(
    (rememberSeen = true) => {
      if (rememberSeen) remember();
      setOpen(false);
    },
    [remember]
  );

  const start = useCallback(() => {
    setStep(0);
    setTypedCount(0);
    setOpen(true);
  }, []);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const data = await getNoticeMessages(50);
      setMessages(data);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // 本次会话第一次进入首页时自动弹出
  useEffect(() => {
    if (pathname !== "/") return;
    try {
      if (sessionStorage.getItem(NOTICE_KEY)) return;
    } catch {
      /* ignore */
    }
    const timer = window.setTimeout(start, 3800);
    return () => window.clearTimeout(timer);
  }, [pathname, start]);

  // 手动打开入口（首页横幅 / 开发者页按钮）
  useEffect(() => {
    const handler = () => start();
    window.addEventListener("yxl:open-dev-announcement", handler);
    return () => window.removeEventListener("yxl:open-dev-announcement", handler);
  }, [start]);

  // 打开时拉取留言、读取上次昵称
  useEffect(() => {
    if (!open) return;
    void loadMessages();
    try {
      const saved = localStorage.getItem(NICK_KEY);
      if (saved) setNickname(saved);
    } catch {
      /* ignore */
    }
  }, [open, loadMessages]);

  // 打字机
  useEffect(() => {
    if (!open) return;
    if (reduced) {
      setTypedCount(line.length);
      return;
    }
    setTypedCount(0);
    const timer = window.setInterval(() => {
      setTypedCount((value) => {
        if (value >= line.length) {
          window.clearInterval(timer);
          return value;
        }
        return value + 1;
      });
    }, 30);
    return () => window.clearInterval(timer);
  }, [open, step, line, reduced]);

  // 滚动锁定 + ESC
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const advance = useCallback(() => {
    if (typing) {
      setTypedCount(line.length);
      return;
    }
    if (!isLast) setStep((s) => s + 1);
  }, [typing, isLast, line.length]);

  const goDeveloper = useCallback(() => {
    close();
    router.push("/developer");
  }, [close, router]);

  const focusBoard = useCallback(() => {
    window.setTimeout(() => {
      boardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      contentRef.current?.focus();
    }, 80);
  }, []);

  const submit = useCallback(async () => {
    const text = content.trim();
    if (!text) {
      setError("先写点什么再发送吧～");
      return;
    }
    if (text.length > MAX_LEN) {
      setError(`最多 ${MAX_LEN} 个字哦`);
      return;
    }
    setPosting(true);
    setError("");
    try {
      const msg = await createNoticeMessage({ nickname: nickname.trim(), content: text });
      setMessages((prev) => [msg, ...prev.filter((m) => m.id !== msg.id)]);
      setContent("");
      setSentId(msg.id);
      try {
        if (nickname.trim()) localStorage.setItem(NICK_KEY, nickname.trim());
      } catch {
        /* ignore */
      }
      addToast("success", "留言已送达！Dream👀 会看到的 ♡");
      window.setTimeout(() => setSentId(null), 2800);
    } catch (e) {
      const detail = e instanceof Error ? e.message : "发送失败，请稍后再试";
      setError(detail);
      addToast("error", detail);
    } finally {
      setPosting(false);
    }
  }, [addToast, content, nickname]);

  const onContentKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
        e.preventDefault();
        void submit();
      }
    },
    [submit]
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[99990] flex items-center justify-center p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="开发者公告与公告留言板"
        >
          <div className="absolute inset-0 bg-[#1B1520]/72 backdrop-blur-[7px]" onClick={() => close()} />

          <motion.div
            initial={{ opacity: 0, y: 34, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 240, damping: 25 }}
            className="relative flex max-h-[94vh] w-full max-w-[1020px] flex-col overflow-y-auto rounded-[24px] border-2 border-[#F0D9C0] bg-[#FFF7EC] shadow-[0_34px_90px_rgba(28,16,10,0.5)] sm:rounded-[30px] md:h-[660px] md:max-h-[92vh] md:overflow-hidden"
          >
            <button
              type="button"
              onClick={() => close()}
              aria-label="关闭公告"
              className="absolute right-3 top-3 z-40 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[#2E2536]/55 text-white/85 backdrop-blur transition-colors hover:bg-[#2E2536]/80"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_342px]">
              {/* ================= 左侧：视觉小说场景 ================= */}
              <div className="flex min-w-0 flex-col md:min-h-0">
                <div
                  className="relative h-[224px] shrink-0 overflow-hidden sm:h-[268px]"
                  style={{
                    background:
                      "linear-gradient(180deg, #2C2438 0%, #584A64 26%, #A97077 54%, #E7A98B 78%, #F6CBA6 100%)",
                  }}
                >
                  {/* 月亮 */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.15, duration: 0.8, ease: "easeOut" }}
                    className="absolute right-[12%] top-[12%] h-16 w-16 rounded-full sm:h-20 sm:w-20"
                    style={{
                      background: "radial-gradient(circle at 34% 32%, #FFF9E6 0%, #FFE3AE 55%, #FFC982 100%)",
                      boxShadow: "0 0 70px 26px rgba(255,214,160,0.42)",
                      animation: "vn-glow 6s ease-in-out infinite",
                    }}
                  />
                  {/* 星星 */}
                  {STARS.map((star, i) => (
                    <span
                      key={i}
                      className="absolute rounded-full bg-[#FFF3D6]"
                      style={{
                        left: star.left,
                        top: star.top,
                        width: star.size,
                        height: star.size,
                        animation: `vn-twinkle ${3.4 + (i % 4) * 0.7}s ease-in-out ${star.delay} infinite`,
                      }}
                    />
                  ))}
                  {/* 云霞 */}
                  <div
                    className="absolute left-[54%] top-[17%] h-8 w-40 rounded-full bg-white/25 blur-xl"
                    style={{ animation: "vn-float-slow 9s ease-in-out infinite" }}
                  />
                  <div
                    className="absolute left-[6%] top-[30%] h-10 w-52 rounded-full bg-[#FFD9C2]/20 blur-2xl"
                    style={{ animation: "vn-float-slow 12s ease-in-out 1.5s infinite" }}
                  />

                  {/* 山坡 */}
                  <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 820 190" preserveAspectRatio="none" aria-hidden>
                    <path
                      d="M0,128 C110,84 214,124 322,96 C448,62 574,110 688,82 C748,68 790,88 820,76 L820,190 L0,190 Z"
                      fill="#7C5C70"
                      opacity="0.55"
                    />
                    <path
                      d="M0,156 C132,112 258,156 396,126 C548,94 690,146 820,120 L820,190 L0,190 Z"
                      fill="#4A3950"
                      opacity="0.9"
                    />
                  </svg>

                  {/* 长椅 */}
                  <svg viewBox="0 0 240 96" className="absolute bottom-[44px] right-[7%] w-[140px] sm:right-[10%] sm:w-[180px]" aria-hidden>
                    <g stroke="#3A2A38" strokeWidth="4" strokeLinecap="round">
                      <path d="M22,30 L206,30" />
                      <path d="M30,44 L214,44" />
                      <path d="M38,66 L210,66" />
                      <path d="M44,66 L44,94" />
                      <path d="M196,66 L196,94" />
                      <path d="M44,44 L44,66" />
                      <path d="M196,44 L196,66" />
                    </g>
                    <g fill="#6C4C55" opacity="0.8">
                      <rect x="44" y="66" width="10" height="6" rx="2" />
                      <rect x="150" y="66" width="10" height="6" rx="2" />
                    </g>
                  </svg>

                  {/* 花瓣 */}
                  {PETALS.map((petal, i) => (
                    <span
                      key={i}
                      className="pointer-events-none absolute top-0 rounded-[60%_40%_55%_45%]"
                      style={{
                        left: petal.left,
                        width: petal.size,
                        height: petal.size * 0.72,
                        background: petal.color,
                        opacity: 0,
                        animation: `vn-petal ${petal.duration} linear ${petal.delay} infinite`,
                        transform: `rotate(${petal.rotate}deg)`,
                      }}
                    />
                  ))}

                  {/* 开屏花瓣爆裂 */}
                  {!reduced && (
                    <div className="pointer-events-none absolute bottom-6 left-10">
                      {BURST.map((b) => (
                        <motion.span
                          key={b.id}
                          initial={{ opacity: 0, x: 0, y: 0, scale: 0.3 }}
                          animate={{ opacity: [0, 1, 1, 0], x: b.x, y: b.y, scale: [0.3, 1, 1, 0.4], rotate: b.rotate }}
                          transition={{ duration: 1.6, delay: 0.35 + b.delay, ease: "easeOut" }}
                          className="absolute h-2 w-2 rounded-full"
                          style={{ background: b.color }}
                        />
                      ))}
                    </div>
                  )}

                  {/* 开发猫 */}
                  <motion.div
                    initial={{ opacity: 0, x: -46, y: 18 }}
                    animate={{ opacity: 1, x: 0, y: 0 }}
                    transition={{ delay: 0.1, type: "spring", stiffness: 160, damping: 18 }}
                    className="absolute bottom-[18px] left-[5%] w-[116px] sm:bottom-[14px] sm:left-[6%] sm:w-[150px]"
                  >
                    <div style={{ animation: "vn-float-slow 5.4s ease-in-out infinite" }}>
                      <DevMascot className="h-auto w-full drop-shadow-[0_16px_22px_rgba(30,16,20,0.35)]" />
                    </div>
                  </motion.div>

                  {/* 顶部标签 */}
                  <div className="absolute left-4 top-3.5 flex flex-col gap-1.5 sm:left-6 sm:top-4">
                    <span
                      className="inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[9px] font-bold tracking-[0.2em] text-white shadow-lg sm:text-[10px]"
                      style={{ background: "linear-gradient(100deg,#2E2536,#54405A)" }}
                    >
                      <Sparkles className="h-3 w-3 text-[#FFD9A8]" />
                      DEVELOPER&apos;S LETTER
                    </span>
                    <span className="w-fit rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[9px] tracking-wider text-white/80 backdrop-blur sm:text-[10px]">
                      开发公告 · 2026.12
                    </span>
                  </div>

                  {/* 企划角标（小屏隐藏） */}
                  <div className="absolute right-14 top-3.5 hidden items-center gap-1.5 rounded-full border border-[#FFD3A8]/50 bg-[#2E2536]/80 px-3 py-1.5 text-[10px] font-medium tracking-wider text-[#FFD9AE] shadow-lg backdrop-blur sm:right-16 sm:top-5 sm:flex">
                    <Gamepad2 className="h-3.5 w-3.5" />
                    {gameProject.codename} · {gameProject.status}
                    <span className="ml-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-[#8BE3C3]" />
                  </div>

                  {/* 留言角标：点一下直接去留言 */}
                  <button
                    type="button"
                    onClick={focusBoard}
                    className="group absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full border border-white/25 bg-[#2E2536]/70 px-3 py-1.5 text-[10px] font-bold text-[#FFE6CC] shadow-lg backdrop-blur transition-transform hover:-translate-y-0.5 hover:bg-[#2E2536]/90 sm:bottom-4 sm:right-5"
                  >
                    <MessageCircleHeart className="h-3.5 w-3.5 text-[#FFB98A]" />
                    <motion.span key={count} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="text-[#FFD9AE]">
                      {count}
                    </motion.span>
                    条留言
                    <ArrowRight className="h-3 w-3 opacity-60 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>

                {/* 对话框 */}
                <div className="relative flex flex-1 flex-col bg-[#FFF7EC] px-3 pb-4 pt-2.5 sm:px-5 sm:pb-5 md:min-h-0">
                  <div className="vn-paper vn-grain pointer-events-none absolute inset-0 opacity-70" />

                  <div
                    className="relative cursor-pointer rounded-[18px] border-2 border-[#EBCFAE] bg-white/88 px-4 pb-3 pt-5 shadow-[0_14px_34px_rgba(140,84,48,0.13)] backdrop-blur-sm sm:rounded-[22px] sm:px-6 sm:pb-4 sm:pt-5"
                    onClick={advance}
                    onTouchStart={(e) => {
                      touchStart.current = e.touches[0].clientX;
                    }}
                    onTouchEnd={(e) => {
                      const startX = touchStart.current;
                      touchStart.current = null;
                      if (startX !== null && Math.abs(startX - e.changedTouches[0].clientX) > 48) {
                        if (!isLast && startX - e.changedTouches[0].clientX > 0) advance();
                        return;
                      }
                      advance();
                    }}
                  >
                    <span className="vn-nameplate absolute -top-3.5 left-4 flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3.5 text-[10px] font-bold tracking-wider text-white sm:left-5 sm:text-[11px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={developer.avatarMoe} alt="" className="h-5 w-5 rounded-full border border-white/70 object-cover" />
                      {developer.nickname} · 开发者
                    </span>

                    <div className="relative min-h-[86px] sm:min-h-[92px]">
                      <AnimatePresence mode="wait">
                        <motion.p
                          key={step}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                          className="vn-serif text-[14.5px] leading-7 sm:text-[16px] sm:leading-8"
                          style={{ color: INK }}
                        >
                          {displayText}
                          {typing && (
                            <span
                              className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5"
                              style={{ background: ORANGE, animation: "vn-caret 0.9s steps(1) infinite" }}
                            />
                          )}
                        </motion.p>
                      </AnimatePresence>
                    </div>

                    <div className="mt-1 flex items-end justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {LINES.map((_, i) => (
                          <span
                            key={i}
                            className="h-1.5 rounded-full transition-all duration-300"
                            style={{ width: i === step ? 18 : 6, background: i === step ? ORANGE : "#E4CDB8" }}
                          />
                        ))}
                        <span className="ml-1.5 text-[9px] tracking-wider text-[#A68B76]">{gameProject.codename}</span>
                      </div>
                      {!isLast && (
                        <span className="flex items-center gap-1 text-[10px] text-[#B99A80]">
                          {typing ? "点击跳过" : "点击继续"}
                          <motion.span animate={{ y: [0, 3, 0] }} transition={{ duration: 1.2, repeat: Infinity }}>
                            ▾
                          </motion.span>
                        </span>
                      )}
                    </div>

                    <AnimatePresence>
                      {isLast && !typing && (
                        <motion.div
                          initial="hidden"
                          animate="show"
                          exit={{ opacity: 0 }}
                          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
                          className="mt-3 flex flex-col gap-2 border-t border-[#EEDCC8] pt-3 sm:flex-row sm:items-center"
                          onClick={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchEnd={(e) => e.stopPropagation()}
                        >
                          <motion.button
                            variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
                            type="button"
                            onClick={() => {
                              close();
                              addToast("success", "谢谢期待！游戏有新进展会第一时间出现在公告里 ♡");
                            }}
                            className="vn-choice-primary inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full px-4 text-[13px] font-bold text-white transition-all"
                          >
                            <Heart className="h-4 w-4" />
                            期待一下
                          </motion.button>
                          <motion.button
                            variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
                            type="button"
                            onClick={goDeveloper}
                            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border-2 border-[#E7B98F] bg-white/70 px-4 text-[13px] font-bold text-[#A65B3E] transition-colors hover:bg-[#FFF1E2]"
                          >
                            认识开发者
                            <ArrowRight className="h-4 w-4" />
                          </motion.button>
                          <motion.button
                            variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
                            type="button"
                            onClick={focusBoard}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full px-3 text-[12px] text-[#A65B3E] transition-colors hover:text-[#7A4A30]"
                          >
                            <MessageCircleHeart className="h-4 w-4" />
                            去留言
                          </motion.button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <p className="mt-2 text-center text-[10px] leading-4 text-[#B49A85]">
                    本次浏览弹出一次 · 留言会公开展示在公告里 · 游戏企划进度在
                    <span className="mx-0.5 text-[#A65B3E]">开发者页</span>
                    更新
                  </p>
                </div>
              </div>

              {/* ================= 右侧：公告留言板 ================= */}
              <aside
                id="dev-notice-board"
                ref={boardRef}
                className="relative flex min-h-[300px] flex-col border-t border-[#EEDCC8] bg-[#FFF8EC] md:min-h-0 md:border-l md:border-t-0"
              >
                {/* 顶部彩色条 */}
                <div className="h-1 w-full shrink-0">
                  <div
                    className="h-full w-full"
                    style={{
                      background: "linear-gradient(90deg,#F08A6B,#E8B97D,#8BE3C3,#F08A6B)",
                      backgroundSize: "200% 100%",
                      animation: "vn-shimmer 6s linear infinite",
                    }}
                  />
                </div>

                {/* 标题 */}
                <div className="flex shrink-0 items-start justify-between gap-2 px-4 pb-1 pt-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-[12px] font-bold tracking-wider text-[#B4623F]">
                      <MessageCircleHeart className="h-4 w-4 text-[#E77C5C]" />
                      公告留言板
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#A68B76]">给这条公告留句话，Dream👀 都会看到</p>
                  </div>
                  <motion.span
                    key={count}
                    initial={{ scale: 1.25 }}
                    animate={{ scale: 1 }}
                    className="mt-0.5 shrink-0 rounded-full bg-[#FDE4CE] px-2.5 py-1 text-[10px] font-bold text-[#B4623F]"
                  >
                    ♡ {count}
                  </motion.span>
                </div>

                {/* 留言列表 */}
                <div className="relative min-h-[120px] flex-1 overflow-hidden">
                  <div className="absolute inset-0 space-y-2 overflow-y-auto px-3 pb-2 pt-2 vn-scroll-hidden md:pb-3">
                    {loading && (
                      <div className="space-y-2">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="h-14 animate-pulse rounded-xl border border-[#F0E0CE] bg-white/60" />
                        ))}
                      </div>
                    )}

                    {!loading && loadError && (
                      <button
                        type="button"
                        onClick={() => void loadMessages()}
                        className="w-full rounded-xl border border-dashed border-[#E7C6A8] bg-white/50 px-3 py-4 text-[11px] text-[#A65B3E]"
                      >
                        留言加载失败，点这里重试
                      </button>
                    )}

                    {!loading && !loadError && messages.length === 0 && (
                      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#E7C6A8] bg-white/45 px-3 py-6 text-center">
                        <motion.div
                          animate={{ y: [0, -5, 0] }}
                          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                          className="grid h-10 w-10 place-items-center rounded-full bg-[#FDE4CE] text-[#E77C5C]"
                        >
                          <Heart className="h-5 w-5" />
                        </motion.div>
                        <p className="text-[11px] font-bold text-[#8A5F45]">还没有留言，来写下第一条期待吧</p>
                        <p className="text-[10px] text-[#B49A85]">你的话会留在这条公告下面 ✨</p>
                      </div>
                    )}

                    {!loading &&
                      !loadError &&
                      messages.map((m) => (
                        <motion.div
                          key={m.id}
                          layout
                          initial={{ opacity: 0, y: 10, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.25 }}
                          className={`rounded-xl border bg-white/85 p-2.5 shadow-sm transition-shadow ${
                            sentId === m.id
                              ? "border-[#F08A6B] shadow-[0_0_0_3px_rgba(240,138,107,0.18)]"
                              : "border-[#F0E0CE]"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white shadow-sm"
                              style={{ background: avatarGradient(m.nickname) }}
                            >
                              {(m.nickname || "路").slice(0, 1)}
                            </span>
                            <span className="truncate text-[11px] font-bold text-[#5A4132]">{m.nickname}</span>
                            <span className="ml-auto shrink-0 text-[9px] text-[#B49A85]">{formatTime(m.created_at)}</span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap break-words text-[11.5px] leading-5 text-[#6B5142]">
                            {m.content}
                          </p>
                        </motion.div>
                      ))}
                  </div>
                </div>

                {/* 输入区 */}
                <div className="relative shrink-0 border-t border-[#EEDCC8] bg-[#FFF4E2]/90 p-3 backdrop-blur">
                  <div className="flex items-center gap-1.5">
                    <input
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value.slice(0, 12))}
                      maxLength={12}
                      placeholder="昵称"
                      aria-label="昵称"
                      className="h-9 w-[74px] shrink-0 rounded-full border border-[#E7C6A8] bg-white/85 px-2.5 text-[11px] text-[#5A4132] outline-none transition focus:border-[#F08A6B] focus:ring-2 focus:ring-[#F08A6B]/15"
                    />
                    <div className="relative min-w-0 flex-1">
                      <input
                        ref={contentRef}
                        value={content}
                        onChange={(e) => setContent(e.target.value.slice(0, MAX_LEN))}
                        onKeyDown={onContentKeyDown}
                        maxLength={MAX_LEN}
                        placeholder="写下一句期待或祝福…"
                        aria-label="留言内容"
                        className="h-9 w-full rounded-full border border-[#E7C6A8] bg-white/90 pl-3 pr-12 text-[12px] text-[#5A4132] outline-none transition placeholder:text-[#C2A990] focus:border-[#F08A6B] focus:ring-2 focus:ring-[#F08A6B]/15"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[9px] text-[#C2A990]">
                        {content.length}/{MAX_LEN}
                      </span>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      disabled={posting || !content.trim()}
                      onClick={() => void submit()}
                      aria-label="发送留言"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white shadow-lg transition-all disabled:cursor-not-allowed disabled:opacity-45"
                      style={{ background: "linear-gradient(135deg,#F08A6B,#E9A46B)" }}
                    >
                      {posting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </motion.button>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2 px-1 text-[9.5px] leading-4">
                    <span className={error ? "text-rose-500" : "text-[#B49A85]"}>
                      {error || "留言会公开展示在公告里，请友善发言"}
                    </span>
                    {sentId !== null && (
                      <motion.span
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="shrink-0 font-bold text-[#4FBFA8]"
                      >
                        已送达 ♡
                      </motion.span>
                    )}
                  </div>

                  {/* 发送成功的小爱心 */}
                  <AnimatePresence>
                    {sentId !== null && !reduced && (
                      <div className="pointer-events-none absolute bottom-9 right-7">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <motion.span
                            key={i}
                            initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                            animate={{
                              opacity: [0, 1, 1, 0],
                              x: (i - 2) * 14,
                              y: -26 - (i % 3) * 12,
                              scale: [0.4, 1, 1, 0.5],
                              rotate: (i - 2) * 12,
                            }}
                            transition={{ duration: 1.1, delay: i * 0.04, ease: "easeOut" }}
                            exit={{ opacity: 0 }}
                            className="absolute h-3 w-3 text-[#F08A6B]"
                          >
                            <Heart className="h-full w-full fill-current" />
                          </motion.span>
                        ))}
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              </aside>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
