"use client";

import { useState, useEffect, useRef, type ChangeEvent, type ClipboardEvent as ReactClipboardEvent } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Newspaper,
  Heart,
  MessageCircle,
  Send,
  LogOut,
  Reply,
  ChevronDown,
  ChevronUp,
  Trash2,
  ImagePlus,
  X,
} from "lucide-react";

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
    </svg>
  );
}
import {
  getMessages,
  createMessage,
  likeMessage,
  deleteMessage,
  uploadAvatar,
  uploadMessageImage,
  getGithubUser,
  type MessageItem,
} from "@/app/api/messages";
import type { GitHubUser } from "@/app/api/types";

// 递归展平嵌套回复，附带"回复谁"信息
function flattenReplies(
  replies: MessageItem[],
  parentMap?: Map<number, string>
): (MessageItem & { replyToUser?: string })[] {
  const map = parentMap ?? new Map<number, string>();
  const result: (MessageItem & { replyToUser?: string })[] = [];
  for (const r of replies) {
    const replyToUser = map.get(r.parent_id!);
    result.push(replyToUser ? { ...r, replyToUser } : r);
    if (r.replies?.length) {
      map.set(r.id, r.nickname || r.github_user?.login || "访客");
      result.push(...flattenReplies(r.replies, map));
    }
  }
  return result;
}

function relativeTime(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (days >= 3) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  return `${days}天前`;
}

/** 完整发布时间，避免只显示「刚刚」而无法追溯 */
function fullTime(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 本地生成的预设头像，不依赖任何外部服务 */
const AVATAR_PRESETS: string[] = (() => {
  const palette = [
    ["#7dd3fc", "#4f46e5"], ["#fca5a5", "#db2777"], ["#86efac", "#059669"],
    ["#fde68a", "#ea580c"], ["#c4b5fd", "#7c3aed"], ["#67e8f9", "#0369a1"],
    ["#f9a8d4", "#be185d"], ["#a7f3d0", "#047857"], ["#fdba74", "#c2410c"],
    ["#93c5fd", "#1d4ed8"], ["#d9f99d", "#4d7c0f"], ["#f0abfc", "#a21caf"],
  ];
  return palette.map(([a, b], i) => {
    const deco = i % 3 === 0
      ? '<circle cx="48" cy="34" r="13" fill="rgba(255,255,255,.9)"/><path d="M20 82c2-17 13-26 28-26s26 9 28 26" fill="rgba(255,255,255,.9)"/>'
      : i % 3 === 1
        ? '<circle cx="34" cy="40" r="16" fill="rgba(255,255,255,.45)"/><circle cx="60" cy="40" r="16" fill="rgba(255,255,255,.9)"/><path d="M18 84h60" stroke="rgba(255,255,255,.9)" stroke-width="7" stroke-linecap="round"/>'
        : '<rect x="26" y="26" width="44" height="44" rx="14" fill="rgba(255,255,255,.85)"/><circle cx="48" cy="48" r="9" fill="' + b + '"/>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="96" height="96" rx="48" fill="url(#g)"/>${deco}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
})();

/** 本设备发布的留言留一份本地副本，接口短暂异常时也不会显示成空列表 */
const MY_MESSAGES_KEY = "yxl_my_messages";

function readMyMessages(): MessageItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MY_MESSAGES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveMyMessages(list: MessageItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MY_MESSAGES_KEY, JSON.stringify(list.slice(-50)));
  } catch {
    // 存储配额不足时忽略，不影响主流程
  }
}

function mergeMyMessages(server: MessageItem[]): MessageItem[] {
  const mine = readMyMessages();
  const ids = new Set<number>();
  const collect = (list: MessageItem[]) => {
    for (const m of list) {
      ids.add(m.id);
      if (m.replies?.length) collect(m.replies);
    }
  };
  collect(server);
  const missing = mine.filter((m) => !ids.has(m.id));
  return [...server, ...missing].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

/** 数据库只存短标识 preset:N，渲染时再映射为内联 SVG，避免长 data URI 被字段长度截断 */
function avatarSrc(value?: string): string {
  if (!value) return "/yxl/images/avatar-yxl.jpg";
  const match = /^preset:(\d+)$/.exec(value);
  if (match) {
    const idx = Number(match[1]);
    if (idx >= 0 && idx < AVATAR_PRESETS.length) return AVATAR_PRESETS[idx];
  }
  return value;
}

export default function MessagesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [user, setUser] = useState<GitHubUser | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = localStorage.getItem("github_user");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [inputValue, setInputValue] = useState("");
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("yxl_avatar") || "";
  });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [replyTo, setReplyTo] = useState<MessageItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<number>>(() => {
    if (typeof window === "undefined") return new Set();
    const saved = localStorage.getItem("liked_messages");
    return saved ? new Set(JSON.parse(saved)) : new Set();
  });
  const [expandedReplies, setExpandedReplies] = useState<Set<number>>(
    new Set()
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // 处理 GitHub 登录回调
  useEffect(() => {
    const token = searchParams.get("token");
    if (token) {
      localStorage.setItem("github_token", token);
      getGithubUser(token).then((u) => {
        setUser(u);
        localStorage.setItem("github_user", JSON.stringify(u));
      });
      // 清除 URL 中的 token
      router.replace("/messages");
    } else {
      // 验证已有 token 是否还有效
      const savedToken = localStorage.getItem("github_token");
      if (savedToken) {
        getGithubUser(savedToken)
          .then((u) => {
            setUser(u);
            localStorage.setItem("github_user", JSON.stringify(u));
          })
          .catch(() => {
            localStorage.removeItem("github_token");
            localStorage.removeItem("github_user");
            setUser(null);
          });
      }
    }
  }, [searchParams, router]);

  // 加载留言：首次加载 + 定时轮询，让其他访客无需刷新即可看到新留言。
  // 页面隐藏时暂停请求，回到前台立即同步一次，避免无效流量。
  const lastSignatureRef = useRef("");
  const failedRef = useRef(0);
  useEffect(() => {
    let active = true;
    let inFlight = false;
    async function load() {
      if (inFlight) return;
      inFlight = true;
      try {
        const fresh = await getMessages({ page: 1, size: 50 });
        if (!active) return;
        const data = mergeMyMessages(fresh);
        failedRef.current = 0;
        setLoadError(false);
        // 仅在数据确实变化时更新，避免每轮都触发整页重渲染。
        const signature = JSON.stringify(
          data.map((m) => [
            m.id,
            m.likes,
            (m.replies ?? []).map((r) => [r.id, r.likes]),
          ])
        );
        if (signature !== lastSignatureRef.current) {
          lastSignatureRef.current = signature;
          setMessages(data);
        }
      } catch {
        // 接口临时失败时明确提示并重试，避免误显示「还没有留言」
        failedRef.current += 1;
        if (active) {
          setLoadError(true);
          // 接口不可用时至少显示本设备已发布的留言，不呈现空白
          setMessages(mergeMyMessages([]));
        }
        if (active && failedRef.current <= 3) {
          window.setTimeout(() => { if (active) load(); }, 1000 * failedRef.current);
        }
      } finally {
        inFlight = false;
        if (active) setLoading(false);
      }
    }
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 4000);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  function handleLogin() {
    window.location.href = "/yxl/api/auth/github/login";
  }

  function handleLogout() {
    localStorage.removeItem("github_token");
    localStorage.removeItem("github_user");
    setUser(null);
  }

  async function handleSubmit() {
    if ((!inputValue.trim() && pendingImages.length === 0) || submitting || uploadingImages) return;
    setSubmitting(true);
    try {
      const created = await createMessage({
        content: inputValue.trim(),
        parent_id: replyTo?.id,
        nickname: nickname.trim() || undefined,
        avatar: avatar || undefined,
        images: pendingImages,
      });
      // 创建接口不回传归属标记，本地提交成功后立即标记为本人所有，
      // 避免删除按钮等到下一轮轮询才出现。
      const newMsg = { ...created, is_owner: true };
      if (replyTo) {
        // 回复：找到顶层父留言，添加到其 replies
        // 递归查找包含 targetId 的顶层留言
        function findTopLevelId(msgs: MessageItem[], targetId: number): number | null {
          for (const m of msgs) {
            if (m.id === targetId) return m.id;
            for (const r of m.replies ?? []) {
              if (r.id === targetId) return m.id;
              // 二级嵌套
              for (const rr of r.replies ?? []) {
                if (rr.id === targetId) return m.id;
              }
            }
          }
          return null;
        }
        const parentId = findTopLevelId(messages, replyTo.id) ?? replyTo.id;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === parentId
              ? { ...m, replies: [...m.replies, newMsg] }
              : m
          )
        );
        setExpandedReplies((prev) => new Set([...prev, parentId]));
      } else {
        // 新留言：添加到顶部
        setMessages((prev) => [newMsg, ...prev]);
      }
      saveMyMessages([...readMyMessages(), newMsg]);
      setInputValue("");
      setPendingImages([]);
      setReplyTo(null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "发送失败";
      alert(msg);
    } finally {
      setSubmitting(false);
    }
  }

  function pickAvatar(url: string) {
    setAvatar(url);
    localStorage.setItem("yxl_avatar", url);
  }

  async function handleAvatarFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const url = await uploadAvatar(file);
      pickAvatar(url);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "头像上传失败");
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  }

  async function handleMessageImages(files: File[] | FileList) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, 8 - pendingImages.length);
    if (!list.length) return;
    setUploadingImages(true);
    try {
      const urls: string[] = [];
      for (const file of list) {
        urls.push(await uploadMessageImage(file));
      }
      setPendingImages((prev) => [...prev, ...urls].slice(0, 8));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "图片上传失败");
    } finally {
      setUploadingImages(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  }

  function handlePaste(e: ReactClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData.items)
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (!files.length) return;
    e.preventDefault();
    void handleMessageImages(files);
  }

  async function handleDelete(msgId: number) {
    if (!window.confirm("确定删除这条留言吗？删除后不可恢复。")) return;
    try {
      await deleteMessage(msgId);
      saveMyMessages(readMyMessages().filter((m) => m.id !== msgId));
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      lastSignatureRef.current = "";
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "删除失败，只能删除本设备发布的留言");
    }
  }

  async function handleLike(msgId: number) {
    const alreadyLiked = likedIds.has(msgId);
    try {
      const updated = await likeMessage(msgId, alreadyLiked);
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (alreadyLiked) next.delete(msgId);
        else next.add(msgId);
        localStorage.setItem("liked_messages", JSON.stringify([...next]));
        return next;
      });
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === msgId) return { ...m, likes: updated.likes };
          return {
            ...m,
            replies: m.replies.map((r) =>
              r.id === msgId ? { ...r, likes: updated.likes } : r
            ),
          };
        })
      );
    } catch {
      // ignore
    }
  }

  function toggleReplies(msgId: number) {
    setExpandedReplies((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  }

  function startReply(msg: MessageItem) {
    setReplyTo(msg);
    setInputValue("");
    setTimeout(() => inputRef.current?.focus(), 100);
  }

  function cancelReply() {
    setReplyTo(null);
    setInputValue("");
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 md:py-12">
      {/* 页头 */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-5 md:mb-10"
      >
        <div className="flex items-center gap-2 md:gap-3 mb-1 md:mb-2">
          <Newspaper className="w-5 h-5 md:w-7 md:h-7 text-sky-500" />
          <h1 className="text-xl md:text-3xl font-bold text-slate-800 dark:text-slate-100">
            留言
          </h1>
        </div>
        <div className="flex items-center justify-between gap-3 ml-7 md:ml-10 mt-1">
          <p className="text-sm md:text-base text-slate-600 dark:text-slate-300">
            写下你的一句话，留在这里
            <span className="ml-2 text-xs text-slate-400 tabular-nums">
              共 {messages.length} 条留言
            </span>
          </p>
          <button
            type="button"
            onClick={() => { lastSignatureRef.current = ""; failedRef.current = 0; window.location.reload(); }}
            className="text-xs text-sky-500 hover:text-sky-600 shrink-0"
          >
            刷新留言
          </button>
        </div>
      </motion.div>

      {/* 输入框 */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.15 }}
        className="mb-5 md:mb-10"
      >
        <div className="rounded-2xl bg-white/50 dark:bg-slate-800/60 backdrop-blur-xl border border-white/30 dark:border-white/10 overflow-hidden">
          {/* 回复提示 */}
          <AnimatePresence>
            {replyTo && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="flex items-center gap-1.5 md:gap-2 px-3 pt-2 md:px-5 md:pt-3 pb-0 text-[10px] md:text-xs text-slate-500 dark:text-slate-400">
                  <Reply className="w-3 h-3 md:w-3.5 md:h-3.5" />
                  <span>
                    回复{" "}
                    <span className="font-medium text-sky-600 dark:text-sky-400">
                      {replyTo.nickname || replyTo.github_user?.login || "访客"}
                    </span>
                  </span>
                  <span className="truncate flex-1 opacity-60">
                    {replyTo.content.slice(0, 50)}
                  </span>
                  <button
                    type="button"
                    onClick={cancelReply}
                    className="text-slate-400 hover:text-red-500 transition-colors ml-1 md:ml-2"
                  >
                    ✕
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="p-3 md:p-4">
            {!user && (
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="你的昵称（可留空）"
                maxLength={16}
                className="w-full mb-2 pb-2 bg-transparent border-b border-slate-200/60 dark:border-white/10 text-xs md:text-sm text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
              />
            )}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-[10px] md:text-xs text-slate-400 shrink-0">头像</span>
              {AVATAR_PRESETS.map((url, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`选择头像 ${i + 1}`}
                  onClick={() => pickAvatar(`preset:${i}`)}
                  className={`w-8 h-8 md:w-9 md:h-9 rounded-full overflow-hidden transition-all ${
                    avatar === `preset:${i}`
                      ? "ring-2 ring-sky-500 scale-110"
                      : "ring-1 ring-white/20 hover:ring-sky-400/60"
                  }`}
                >
                  <img src={url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
              <button
                type="button"
                aria-label="上传自定义头像"
                onClick={() => fileRef.current?.click()}
                disabled={uploadingAvatar}
                className="w-8 h-8 md:w-9 md:h-9 rounded-full border border-dashed border-slate-400 dark:border-slate-500 flex items-center justify-center text-slate-400 hover:text-sky-500 hover:border-sky-500 disabled:opacity-50 transition-colors"
                title="上传自定义头像"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              {avatar && (
                <div className="flex items-center gap-1.5 pl-2 ml-1 border-l border-slate-200/40 dark:border-white/10">
                  <span className="text-[10px] text-slate-400 shrink-0">当前头像</span>
                  <img
                    src={avatarSrc(avatar)}
                    alt="当前头像预览"
                    className="w-9 h-9 md:w-10 md:h-10 rounded-full object-cover ring-2 ring-sky-500/70 shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => pickAvatar("")}
                    className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    清除
                  </button>
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarFile}
              />
            </div>
            {pendingImages.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {pendingImages.map((url) => (
                  <div key={url} className="relative group">
                    <img
                      src={url}
                      alt="待发送图片"
                      className="w-16 h-16 md:w-20 md:h-20 rounded-lg object-cover border border-white/30 dark:border-white/10"
                    />
                    <button
                      type="button"
                      aria-label="移除图片"
                      onClick={() => setPendingImages((prev) => prev.filter((u) => u !== url))}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center opacity-90 hover:bg-rose-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {uploadingImages && (
                  <span className="self-center text-[10px] text-slate-400">图片上传中...</span>
                )}
              </div>
            )}
            <textarea
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onPaste={handlePaste}
              placeholder={replyTo ? "写下你的回复..." : "说点什么吧..."}
              disabled={false}
              rows={3}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  handleSubmit();
                }
              }}
              className="w-full bg-transparent text-xs md:text-sm text-slate-700 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
            <div className="flex items-center justify-between mt-2 pt-2 md:mt-3 md:pt-3 border-t border-slate-200/50 dark:border-white/5">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  aria-label="添加图片"
                  title="选择图片或直接粘贴截图"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={uploadingImages || pendingImages.length >= 8}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-sky-500 hover:bg-sky-500/10 disabled:opacity-40 transition-colors shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleMessageImages(e.target.files || [])}
                />
                <span className="text-[10px] md:text-xs text-slate-400 truncate">
                  <span className="hidden md:inline">Ctrl + Enter 发送 · 可直接粘贴截图</span>
                  <span className="md:hidden">可粘贴图片 · 点击发送</span>
                </span>
              </div>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={(!inputValue.trim() && pendingImages.length === 0) || submitting || uploadingImages}
                className="flex items-center justify-center gap-1.5 min-h-[44px] px-5 py-2 md:min-h-0 md:px-4 md:py-1.5 rounded-full bg-sky-500 text-xs font-medium text-white hover:bg-sky-600 active:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                <Send className="w-4 h-4 md:w-3.5 md:h-3.5" />
                {submitting ? "发送中..." : replyTo ? "回复" : "发送"}
              </button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* 加载失败：与真正的空列表区分 */}
      {!loading && loadError && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12 md:py-20 text-slate-400"
        >
          <Newspaper className="w-8 h-8 md:w-12 md:h-12 mx-auto mb-3 md:mb-4 opacity-40" />
          <p className="text-sm md:text-base mb-3">留言加载失败，请稍后重试</p>
          <button
            type="button"
            onClick={() => { failedRef.current = 0; window.location.reload(); }}
            className="px-4 py-2 rounded-full bg-sky-500 text-white text-xs hover:bg-sky-600"
          >
            重新加载
          </button>
        </motion.div>
      )}

      {/* 空状态 */}
      {!loading && !loadError && messages.length === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12 md:py-20 text-slate-400"
        >
          <Newspaper className="w-8 h-8 md:w-12 md:h-12 mx-auto mb-3 md:mb-4 opacity-40" />
          <p className="text-sm md:text-base">还没有留言，来抢沙发吧~</p>
        </motion.div>
      )}

      {/* 留言列表 */}
      <div className="space-y-3 md:space-y-5">
        {messages.map((msg, idx) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: idx * 0.05 }}
          >
            <MessageCard
              msg={msg}
              likedIds={likedIds}
              expandedReplies={expandedReplies}
              onLike={handleLike}
              onReply={startReply}
              onToggleReplies={toggleReplies}
              onDelete={handleDelete}
              onPreview={setPreviewImage}
            />
          </motion.div>
        ))}
      </div>

      {/* 图片大图查看 */}
      <AnimatePresence>
        {previewImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 cursor-zoom-out"
          >
            <button
              type="button"
              aria-label="关闭图片"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
              onClick={() => setPreviewImage(null)}
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewImage}
              alt="留言图片大图"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl cursor-default"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MessageImages({
  images,
  onPreview,
}: {
  images?: string[];
  onPreview: (url: string) => void;
}) {
  if (!images?.length) return null;
  return (
    <div className={`grid gap-2 mb-3 md:mb-4 ${images.length === 1 ? "grid-cols-1 max-w-xs" : "grid-cols-2 md:grid-cols-3"}`}>
      {images.map((url) => (
        <button
          key={url}
          type="button"
          onClick={() => onPreview(url)}
          className="relative block overflow-hidden rounded-lg border border-white/30 dark:border-white/10 bg-slate-100/50 dark:bg-slate-700/40 group"
        >
          <img
            src={url}
            alt="留言图片"
            className={`w-full object-cover transition-transform duration-300 group-hover:scale-105 ${images.length === 1 ? "max-h-64" : "h-24 md:h-32"}`}
          />
        </button>
      ))}
    </div>
  );
}

function MessageCard({
  msg,
  likedIds,
  expandedReplies,
  onLike,
  onReply,
  onToggleReplies,
  onDelete,
  onPreview,
}: {
  msg: MessageItem;
  likedIds: Set<number>;
  expandedReplies: Set<number>;
  onLike: (id: number) => void;
  onReply: (msg: MessageItem) => void;
  onToggleReplies: (id: number) => void;
  onDelete: (id: number) => void;
  onPreview: (url: string) => void;
}) {
  const isExpanded = expandedReplies.has(msg.id);
  const flatReplies = flattenReplies(msg.replies ?? []);
  const replyCount = flatReplies.length;

  return (
    <div className="rounded-2xl bg-white/50 dark:bg-slate-800/60 backdrop-blur-xl border border-white/30 dark:border-white/10 shadow-sm overflow-hidden hover:shadow-md transition-shadow duration-300">
      <div className="p-3 md:p-5">
        {/* 用户信息 */}
        <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-3">
          <img
            src={avatarSrc(msg.avatar || msg.github_user?.avatar)}
            alt={msg.nickname || msg.github_user?.login || "访客"}
            className="w-8 h-8 md:w-9 md:h-9 rounded-full object-cover shrink-0"
          />
          <div className="flex-1 min-w-0">
            <span className="text-xs md:text-sm font-semibold text-slate-800 dark:text-slate-200">
              {msg.nickname || msg.github_user?.login || "访客"}
            </span>
            {msg.github_user?.bio && (
              <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 truncate">
                {msg.github_user.bio}
              </p>
            )}
          </div>
          <span className="text-[10px] md:text-xs text-slate-400 dark:text-slate-500 shrink-0 text-right">
            {relativeTime(msg.created_at)}
            <span className="block text-[9px] opacity-70 tabular-nums">
              {fullTime(msg.created_at)}
            </span>
          </span>
        </div>

        {/* 内容 */}
        {msg.content && (
          <p className="text-xs md:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap mb-3 md:mb-4">
            {msg.content}
          </p>
        )}
        <MessageImages images={msg.images} onPreview={onPreview} />

        {/* 操作栏 */}
        <div className="flex items-center gap-2 md:gap-4 pt-2 md:pt-3 border-t border-slate-200/50 dark:border-white/5">
          <button
            type="button"
            onClick={() => onLike(msg.id)}
            className={`flex items-center gap-1 md:gap-1.5 text-[10px] md:text-xs transition-colors ${
              likedIds.has(msg.id)
                ? "text-pink-500"
                : "text-slate-400 hover:text-pink-500"
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 md:w-4 md:h-4 transition-all duration-300 ${
                likedIds.has(msg.id) ? "fill-pink-500 scale-110" : ""
              }`}
            />
            <span>{msg.likes}</span>
          </button>

          <button
            type="button"
            onClick={() => onReply(msg)}
            className="flex items-center gap-1 md:gap-1.5 text-[10px] md:text-xs text-slate-400 hover:text-sky-500 transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5 md:w-4 md:h-4" />
            <span>回复</span>
          </button>

          {replyCount > 0 && (
            <button
              type="button"
              onClick={() => onToggleReplies(msg.id)}
              className="flex items-center gap-1 md:gap-1.5 text-[10px] md:text-xs text-slate-400 hover:text-blue-500 transition-colors ml-auto"
            >
              {isExpanded ? (
                <ChevronUp className="w-3 h-3 md:w-3.5 md:h-3.5" />
              ) : (
                <ChevronDown className="w-3 h-3 md:w-3.5 md:h-3.5" />
              )}
              <span>
                {replyCount} 条回复
              </span>
            </button>
          )}

          {msg.is_owner && (
            <button
              type="button"
              onClick={() => onDelete(msg.id)}
              className="flex items-center gap-1 md:gap-1.5 text-[10px] md:text-xs text-slate-400 hover:text-red-500 transition-colors ml-auto"
              title="仅可删除本设备发布的留言"
            >
              <Trash2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
              <span>删除</span>
            </button>
          )}
        </div>
      </div>

      {/* 回复列表 */}
      <AnimatePresence>
        {isExpanded && replyCount > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-200/50 dark:border-white/5 bg-slate-50/50 dark:bg-slate-900/30">
              {flatReplies.map((reply) => (
                <ReplyCard
                  key={reply.id}
                  reply={reply}
                  likedIds={likedIds}
                  onLike={onLike}
                  onReply={onReply}
                  onPreview={onPreview}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ReplyCard({
  reply,
  likedIds,
  onLike,
  onReply,
  onPreview,
}: {
  reply: MessageItem & { replyToUser?: string };
  likedIds: Set<number>;
  onLike: (id: number) => void;
  onReply: (msg: MessageItem) => void;
  onPreview: (url: string) => void;
}) {
  return (
    <div className="px-3 py-2 md:px-5 md:py-3 border-b border-slate-200/30 dark:border-white/5 last:border-0">
      <div className="flex items-start gap-2 md:gap-3">
        <img
          src={avatarSrc(reply.avatar || reply.github_user?.avatar)}
          alt={reply.nickname || reply.github_user?.login || "访客"}
          className="w-6 h-6 md:w-7 md:h-7 rounded-full object-cover shrink-0 mt-0.5"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 md:gap-2 mb-0.5 md:mb-1">
            <span className="text-[10px] md:text-xs font-semibold text-slate-700 dark:text-slate-300">
              {reply.nickname || reply.github_user?.login || "访客"}
            </span>
            <span className="text-[10px] md:text-xs text-slate-400" title={fullTime(reply.created_at)}>
              {relativeTime(reply.created_at)} · {fullTime(reply.created_at)}
            </span>
          </div>
          <p className="text-xs md:text-sm text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-wrap">
            {reply.replyToUser && (
              <span className="text-sky-500 dark:text-sky-400 mr-1">
                回复 @{reply.replyToUser}：
              </span>
            )}
            {reply.content}
          </p>
          <MessageImages images={reply.images} onPreview={onPreview} />
          <div className="flex items-center gap-2 md:gap-3 mt-1.5 md:mt-2">
            <button
              type="button"
              onClick={() => onLike(reply.id)}
              className={`flex items-center gap-0.5 md:gap-1 text-[10px] md:text-xs transition-colors ${
                likedIds.has(reply.id)
                  ? "text-pink-500"
                  : "text-slate-400 hover:text-pink-500"
              }`}
            >
              <Heart
                className={`w-3 h-3 md:w-3.5 md:h-3.5 ${
                  likedIds.has(reply.id) ? "fill-pink-500" : ""
                }`}
              />
              <span>{reply.likes}</span>
            </button>
            <button
              type="button"
              onClick={() => onReply(reply)}
              className="flex items-center gap-0.5 md:gap-1 text-[10px] md:text-xs text-slate-400 hover:text-sky-500 transition-colors"
            >
              <Reply className="w-3 h-3 md:w-3.5 md:h-3.5" />
              <span>回复</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export const dynamic = "force-dynamic";
