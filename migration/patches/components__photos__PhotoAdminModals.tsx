"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, Reorder, motion, useDragControls } from "framer-motion";
import {
  Check,
  GripVertical,
  ImagePlus,
  Loader2,
  LogOut,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  addPhoto,
  createAlbum,
  deletePhoto,
  getAlbumById,
  getAlbumPhotos,
  getPhotoAdminSessions,
  logoutAllPhotoAdmin,
  photoAdminLogin,
  revokePhotoAdminSession,
  updateAlbum,
  updatePhoto,
  uploadAlbumPhoto,
  type AlbumItem,
  type PhotoAdminSessionInfo,
  type PhotoItem,
} from "@/app/api/albums";
import { photoThumbUrl } from "./imageUrls";

function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
          onClick={onClose}
        >
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" />
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 18 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[88vh] overflow-y-auto rounded-2xl md:rounded-3xl bg-white/80 dark:bg-slate-900/85 backdrop-blur-2xl border border-white/50 dark:border-white/10 shadow-2xl`}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-5 py-4 md:px-7 md:py-5 border-b border-slate-200/50 dark:border-white/10 bg-white/70 dark:bg-slate-900/80 backdrop-blur-xl">
              <div>
                <h2 className="text-base md:text-lg font-bold text-slate-800 dark:text-white">{title}</h2>
                {subtitle && <p className="text-[11px] md:text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/60 dark:bg-slate-800/60 text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 md:px-7 md:py-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PhotoAdminLoginModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [username, setUsername] = useState("杨小丽");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const saved = localStorage.getItem("yxl_photo_admin_last_user");
    if (saved) setUsername(saved);
    setPassword("");
    setError("");
  }, [open]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("请输入账号与密码");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await photoAdminLogin({ username: username.trim(), password, remember });
      localStorage.setItem("yxl_photo_admin_last_user", username.trim());
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalShell open={open} onClose={onClose} title="照片墙管理员登录" subtitle="仅相册管理需要登录，访客浏览不受影响">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">账号</label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            data-testid="login-username"
            className="w-full px-4 py-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-sm text-slate-800 dark:text-white outline-none focus:border-sky-400"
            placeholder="请输入管理员账号"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">密码</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            data-testid="login-password"
            className="w-full px-4 py-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-sm text-slate-800 dark:text-white outline-none focus:border-sky-400"
            placeholder="请输入密码"
          />
        </div>
        <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-sky-500 focus:ring-sky-400"
          />
          <span>
            记住这台设备 30 天
            <span className="block text-[10px] text-slate-400 mt-0.5">关闭后仅保持 12 小时；登录信息存放在 HttpOnly Cookie，可在「登录设备」中随时撤销。</span>
          </span>
        </label>
        {error && <p className="text-xs text-rose-500 bg-rose-500/10 rounded-lg px-3 py-2">{error}</p>}
        <button
          type="submit"
          data-testid="login-submit"
          disabled={loading}
          className="w-full min-h-[44px] rounded-xl bg-sky-500 text-white text-sm font-medium hover:bg-sky-600 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
          {loading ? "验证中..." : "登录并继续"}
        </button>
        <p className="text-[10px] leading-relaxed text-slate-400">
          账号由站点维护者配置，密码以 bcrypt 哈希保存在服务器，不会写入网页或数据库明文。若在公共设备登录，使用完毕后请点击「退出登录」或在「登录设备」中撤销该设备。
        </p>
      </form>
    </ModalShell>
  );
}

export function AlbumFormModal({
  open,
  album,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean;
  album: AlbumItem | null;
  onClose: () => void;
  onSaved: (album: AlbumItem) => void;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(album?.title || "");
    setDescription(album?.description || "");
    setError("");
  }, [open, album]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("相册名称不能为空");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = album
        ? await updateAlbum(album.id, { title: title.trim(), description: description.trim() })
        : await createAlbum({ title: title.trim(), description: description.trim() });
      onSaved(saved);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={album ? "编辑相册" : "新建相册"}
      subtitle={album ? "修改相册名称与说明，不会影响已有照片" : "像手机图库一样，为不同主题建立独立相册"}
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">相册名称</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            className="w-full px-4 py-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-sm text-slate-800 dark:text-white outline-none focus:border-sky-400"
            data-testid="album-title-input"
            placeholder="例如：她的日常、毕业季、学院场景"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">相册说明（可选）</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={500}
            className="w-full px-4 py-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-sm text-slate-800 dark:text-white outline-none focus:border-sky-400 resize-none"
            placeholder="写一句这个相册的记录"
          />
        </div>
        {error && <p className="text-xs text-rose-500 bg-rose-500/10 rounded-lg px-3 py-2">{error}</p>}
        <button
          type="submit"
          data-testid="album-save"
          disabled={saving}
          className="w-full min-h-[44px] rounded-xl bg-sky-500 text-white text-sm font-medium hover:bg-sky-600 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {saving ? "保存中..." : album ? "保存修改" : "创建相册"}
        </button>
        {album && onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="w-full min-h-[44px] rounded-xl bg-rose-500/10 text-rose-500 text-sm font-medium hover:bg-rose-500/15 flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" /> 删除这个相册
          </button>
        )}
      </form>
    </ModalShell>
  );
}

type PendingUpload = { id: string; file: File; preview: string; caption: string };

export function PhotoUploadModal({
  open,
  albums,
  initialAlbumId,
  onClose,
  onDone,
  onAlbumCreated,
}: {
  open: boolean;
  albums: AlbumItem[];
  initialAlbumId?: number | null;
  onClose: () => void;
  onDone: (albumId: number, created: PhotoItem[], album: AlbumItem | null) => void;
  onAlbumCreated?: (album: AlbumItem) => void;
}) {
  const [albumId, setAlbumId] = useState<number | "">("");
  const albumIdRef = useRef<number | "">("");
  const [localAlbums, setLocalAlbums] = useState<AlbumItem[]>(albums);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [createError, setCreateError] = useState("");
  const [createSaving, setCreateSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const initial = initialAlbumId ?? albums[0]?.id ?? "";
    setLocalAlbums(albums);
    setAlbumId(initial);
    albumIdRef.current = initial;
    setPending([]);
    setProgress("");
    setError("");
    setUploading(false);
    setCreating(false);
    setNewTitle("");
    setCreateError("");
    // 只在打开弹窗时初始化，避免父级刷新把用户刚选中的新相册重置
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const createNewAlbum = async () => {
    if (!newTitle.trim()) {
      setCreateError("请输入相册名称");
      return;
    }
    setCreateSaving(true);
    setCreateError("");
    try {
      const created = await createAlbum({ title: newTitle.trim() });
      setLocalAlbums((prev) => [...prev, created]);
      setAlbumId(created.id);
      albumIdRef.current = created.id;
      setNewTitle("");
      setCreating(false);
      onAlbumCreated?.(created);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : "新建相册失败");
    } finally {
      setCreateSaving(false);
    }
  };

  const addFiles = (files: FileList | File[]) => {
    const images = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!images.length) return;
    setPending((prev) => {
      const room = 20 - prev.length;
      const next = images.slice(0, Math.max(0, room)).map((file) => ({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        preview: URL.createObjectURL(file),
        caption: "",
      }));
      return [...prev, ...next];
    });
  };

  const removePending = (id: string) => {
    setPending((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((p) => p.id !== id);
    });
  };

  const submit = async () => {
    const targetAlbumId = albumIdRef.current;
    if (!targetAlbumId) {
      setError("请先选择或新建一个相册");
      return;
    }
    if (!pending.length) {
      setError("请先选择照片");
      return;
    }
    setUploading(true);
    setError("");
    const created: PhotoItem[] = [];
    try {
      // 两个并发上传，兼顾速度与 1.8 GB 小服务器的图片转码压力
      let cursor = 0;
      let finished = 0;
      const worker = async () => {
        while (cursor < pending.length) {
          const item = pending[cursor++];
          const uploaded = await uploadAlbumPhoto(item.file);
          const photo = await addPhoto({
            album_id: Number(targetAlbumId),
            url: uploaded.url,
            caption: item.caption.trim(),
            orientation: uploaded.orientation,
          });
          created.push(photo);
          finished += 1;
          setProgress(`正在上传 ${finished} / ${pending.length}`);
        }
      };
      await Promise.all([worker(), worker()]);
      created.sort((a, b) => b.id - a.id);
      setProgress("上传完成");
      pending.forEach((p) => URL.revokeObjectURL(p.preview));
      const fresh = await getAlbumById(Number(targetAlbumId)).catch(() => null);
      onDone(Number(targetAlbumId), created, fresh);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "上传失败";
      if (created.length > 0) {
        // 部分成功也立即展示，剩余照片可稍后重试
        const fresh = await getAlbumById(Number(targetAlbumId)).catch(() => null);
        onDone(Number(targetAlbumId), created, fresh);
      } else {
        setError(message);
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <ModalShell open={open} onClose={onClose} title="添加照片" subtitle="选择相册、批量上传，并为每张照片填写说明" wide>
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">上传到相册</label>
            <button
              type="button"
              data-testid="upload-create-toggle"
              onClick={() => { setCreating((v) => !v); setCreateError(""); }}
              className="inline-flex items-center gap-1 text-[11px] text-sky-500 hover:text-sky-600"
            >
              <Plus className="w-3.5 h-3.5" /> 新建相册
            </button>
          </div>
          <select
            data-testid="upload-album-select"
            value={albumId}
            onChange={(e) => {
              const value = e.target.value ? Number(e.target.value) : "";
              setAlbumId(value);
              albumIdRef.current = value;
            }}
            className="w-full px-4 py-2.5 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 text-sm text-slate-800 dark:text-white outline-none focus:border-sky-400"
          >
            <option value="">请选择相册</option>
            {localAlbums.map((album) => (
              <option key={album.id} value={album.id}>{album.title}（{album.photo_count} 张）</option>
            ))}
          </select>
          {creating && (
            <div className="mt-2 p-2.5 rounded-xl bg-sky-500/5 border border-sky-400/30">
              <div className="flex gap-2">
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void createNewAlbum(); } }}
                  data-testid="upload-new-title"
                  placeholder="新相册名称，例如：毕业季"
                  maxLength={100}
                  className="flex-1 px-3 py-2 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  data-testid="upload-create-confirm"
                  onClick={createNewAlbum}
                  disabled={createSaving}
                  className="px-3 py-2 rounded-lg bg-sky-500 text-white text-xs font-medium hover:bg-sky-600 disabled:opacity-50"
                >
                  {createSaving ? "创建中..." : "创建"}
                </button>
              </div>
              {createError && <p className="text-[10px] text-rose-500 mt-1.5">{createError}</p>}
            </div>
          )}
          {localAlbums.length === 0 && !creating && <p className="text-[11px] text-amber-500 mt-1.5">还没有相册，点击右上角「新建相册」先建一个。</p>}
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
          className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${dragging ? "border-sky-400 bg-sky-500/10" : "border-slate-300/70 dark:border-white/15"}`}
        >
          <UploadCloud className="w-8 h-8 mx-auto mb-2 text-sky-500/70" />
          <p className="text-xs text-slate-500 dark:text-slate-400">将照片拖到这里，或点击选择文件</p>
          <p className="text-[10px] text-slate-400 mt-1">支持 JPG / PNG / WEBP / GIF，单张不超过 12MB，单批最多 20 张</p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-sky-500 text-white text-xs font-medium hover:bg-sky-600"
          >
            <ImagePlus className="w-4 h-4" /> 选择照片
          </button>
          <input
            ref={inputRef}
            data-testid="upload-file"
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => { addFiles(e.target.files || []); e.target.value = ""; }}
          />
        </div>

        {pending.length > 0 && (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {pending.map((item) => (
              <div key={item.id} className="flex items-center gap-3 p-2 rounded-xl bg-white/50 dark:bg-slate-800/50 border border-white/40 dark:border-white/10">
                <img src={item.preview} alt={item.file.name} className="w-14 h-14 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.file.name}</p>
                  <input
                    value={item.caption}
                    onChange={(e) => setPending((prev) => prev.map((p) => p.id === item.id ? { ...p, caption: e.target.value } : p))}
                    maxLength={200}
                    data-testid="upload-caption"
                    placeholder="照片说明（可选）"
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-sky-400"
                  />
                </div>
                <button type="button" aria-label="移除" onClick={() => removePending(item.id)} className="w-7 h-7 rounded-full text-slate-400 hover:text-rose-500 flex items-center justify-center">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {error && <p className="text-xs text-rose-500 bg-rose-500/10 rounded-lg px-3 py-2">{error}</p>}
        {progress && <p className="text-xs text-sky-500">{progress}</p>}

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">已选择 {pending.length} 张</span>
          <button
            type="button"
            data-testid="upload-submit"
            onClick={submit}
            disabled={uploading || !pending.length || !albumId}
            className="min-h-[44px] px-6 rounded-xl bg-sky-500 text-white text-sm font-medium hover:bg-sky-600 disabled:opacity-50 flex items-center gap-2"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
            {uploading ? "上传中..." : "开始上传"}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function SortablePhotoRow({
  photo,
  isCover,
  onSaveCaption,
  onSetCover,
  onDelete,
}: {
  photo: PhotoItem;
  isCover: boolean;
  onSaveCaption: (caption: string) => Promise<void>;
  onSetCover: () => Promise<void>;
  onDelete: () => void;
}) {
  const controls = useDragControls();
  const [caption, setCaption] = useState(photo.caption);
  const [saving, setSaving] = useState(false);

  useEffect(() => setCaption(photo.caption), [photo.caption]);

  const save = async () => {
    if (caption === photo.caption) return;
    setSaving(true);
    try {
      await onSaveCaption(caption);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Reorder.Item
      value={photo}
      dragListener={false}
      dragControls={controls}
      className="flex items-center gap-3 p-2.5 rounded-xl bg-white/60 dark:bg-slate-800/60 border border-white/40 dark:border-white/10"
    >
      <button
        type="button"
        aria-label="拖动排序"
        onPointerDown={(e) => controls.start(e)}
        className="text-slate-400 hover:text-sky-500 cursor-grab active:cursor-grabbing touch-none"
      >
        <GripVertical className="w-5 h-5" />
      </button>
      <img
        src={photoThumbUrl(photo.url) || photo.url}
        alt={photo.caption || "照片"}
        loading="lazy"
        decoding="async"
        className="w-16 h-16 rounded-lg object-cover shrink-0"
      />
      <div className="flex-1 min-w-0">
        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          onBlur={save}
          maxLength={200}
          placeholder="添加照片说明"
          className="w-full px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-sky-400"
        />
        <p className="text-[10px] text-slate-400 mt-1">{saving ? "保存中..." : isCover ? "当前封面" : `排序 ${photo.sort}`}</p>
      </div>
      <button
        type="button"
        onClick={onSetCover}
        title="设为封面"
        className={`w-8 h-8 rounded-full flex items-center justify-center ${isCover ? "text-amber-500 bg-amber-500/10" : "text-slate-400 hover:text-amber-500"}`}
      >
        <Star className={`w-4 h-4 ${isCover ? "fill-amber-400" : ""}`} />
      </button>
      <button
        type="button"
        onClick={onDelete}
        title="删除照片"
        className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-500 flex items-center justify-center"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </Reorder.Item>
  );
}

export function PhotoManagerModal({
  open,
  album,
  onClose,
  onChanged,
}: {
  open: boolean;
  album: AlbumItem | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [cover, setCover] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !album) return;
    setLoading(true);
    setError("");
    setCover(album.cover);
    getAlbumPhotos(album.id)
      .then(setPhotos)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "加载照片失败"))
      .finally(() => setLoading(false));
  }, [open, album]);

  const persistOrder = async (next: PhotoItem[]) => {
    setPhotos(next);
    try {
      await Promise.all(next.map((p, i) => updatePhoto(p.id, { sort: i + 1 })));
      onChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "排序保存失败");
    }
  };

  const setAsCover = async (photo: PhotoItem) => {
    if (!album) return;
    await updateAlbum(album.id, { cover: photo.url });
    setCover(photo.url);
    onChanged();
  };

  const remove = async (photo: PhotoItem) => {
    if (!window.confirm("确定删除这张照片吗？删除后不可恢复。")) return;
    await deletePhoto(photo.id);
    setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    onChanged();
  };

  return (
    <ModalShell open={open} onClose={onClose} title={album ? `管理照片 · ${album.title}` : "管理照片"} subtitle="拖动左侧手柄可调整顺序，修改说明后移开焦点自动保存" wide>
      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>
      ) : error ? (
        <p className="text-xs text-rose-500 bg-rose-500/10 rounded-lg px-3 py-2">{error}</p>
      ) : photos.length === 0 ? (
        <div className="py-12 text-center text-slate-400"><ImagePlus className="w-8 h-8 mx-auto mb-2 opacity-40" /><p className="text-xs">这个相册还没有照片</p></div>
      ) : (
        <Reorder.Group axis="y" values={photos} onReorder={persistOrder} className="space-y-2">
          {photos.map((photo) => (
            <SortablePhotoRow
              key={photo.id}
              photo={photo}
              isCover={cover === photo.url}
              onSaveCaption={async (caption) => {
                await updatePhoto(photo.id, { caption });
                setPhotos((prev) => prev.map((p) => p.id === photo.id ? { ...p, caption } : p));
                onChanged();
              }}
              onSetCover={() => setAsCover(photo)}
              onDelete={() => remove(photo)}
            />
          ))}
        </Reorder.Group>
      )}
    </ModalShell>
  );
}

export function DeviceSessionsModal({
  open,
  onClose,
  onLoggedOut,
}: {
  open: boolean;
  onClose: () => void;
  onLoggedOut: () => void;
}) {
  const [sessions, setSessions] = useState<PhotoAdminSessionInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = () => {
    setLoading(true);
    setError("");
    getPhotoAdminSessions()
      .then(setSessions)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "加载设备失败"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) load();
  }, [open]);

  const revoke = async (session: PhotoAdminSessionInfo) => {
    if (!window.confirm(session.is_current ? "撤销当前设备会立即退出登录，是否继续？" : "撤销后该设备需要重新登录，是否继续？")) return;
    const res = await revokePhotoAdminSession(session.id);
    if (res.current) {
      onLoggedOut();
      return;
    }
    load();
  };

  const logoutAll = async () => {
    if (!window.confirm("将退出所有设备，包括当前设备。是否继续？")) return;
    await logoutAllPhotoAdmin();
    onLoggedOut();
  };

  return (
    <ModalShell open={open} onClose={onClose} title="登录设备" subtitle="每一台记住登录的设备都会单独记录，可随时撤销" wide>
      {loading ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 text-sky-500 animate-spin" /></div>
      ) : error ? (
        <p className="text-xs text-rose-500 bg-rose-500/10 rounded-lg px-3 py-2">{error}</p>
      ) : (
        <div className="space-y-2">
          {sessions.map((session) => (
            <div key={session.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/60 dark:bg-slate-800/60 border border-white/40 dark:border-white/10">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${session.is_current ? "bg-sky-500/15 text-sky-500" : "bg-slate-500/10 text-slate-400"}`}>
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                  {session.device_label}
                  {session.is_current && <span className="ml-2 text-[9px] px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-500">当前设备</span>}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">IP {session.ip} · 最近 {session.last_seen_at.replace("T", " ").slice(0, 16)}</p>
                <p className="text-[10px] text-slate-400">登录 {session.created_at.replace("T", " ").slice(0, 16)} · 有效至 {session.expires_at.replace("T", " ").slice(0, 16)}</p>
              </div>
              <button
                type="button"
                onClick={() => revoke(session)}
                className="px-3 py-1.5 rounded-full text-[11px] text-slate-500 hover:text-rose-500 border border-slate-200/70 dark:border-white/10"
              >
                撤销
              </button>
            </div>
          ))}
          {sessions.length === 0 && <p className="text-center text-xs text-slate-400 py-8">暂无有效登录记录</p>}
          <button
            type="button"
            onClick={logoutAll}
            className="w-full mt-3 min-h-[44px] rounded-xl bg-rose-500/10 text-rose-500 text-sm font-medium hover:bg-rose-500/15 flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" /> 退出全部设备
          </button>
          <p className="text-[10px] leading-relaxed text-slate-400 mt-2">
            建议在公共设备使用完毕后立即撤销该设备。撤销后对应 Cookie 会失效，其他设备不受影响（「退出全部设备」除外）。
          </p>
        </div>
      )}
    </ModalShell>
  );
}
