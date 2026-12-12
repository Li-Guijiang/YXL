"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Camera,
  ImagePlus,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import AlbumCard from "@/components/photos/AlbumCard";
import AlbumViewer from "@/components/photos/AlbumViewer";
import Lightbox from "@/components/photos/Lightbox";
import type { AlbumSummary, PhotoOrientation, PhotoView } from "@/components/photos/types";
import { photoThumbUrl } from "@/components/photos/imageUrls";
import {
  deleteAlbum as deleteAlbumApi,
  getAlbumPhotos,
  getAlbums,
  photoAdminLogout,
  photoAdminMe,
  type AlbumItem,
  type PhotoAdminInfo,
  type PhotoItem,
} from "@/app/api";
import {
  AlbumFormModal,
  DeviceSessionsModal,
  PhotoAdminLoginModal,
  PhotoManagerModal,
  PhotoUploadModal,
} from "@/components/photos/PhotoAdminModals";

function toAlbumSummary(a: AlbumItem): AlbumSummary {
  return {
    id: a.id,
    title: a.title,
    description: a.description || "",
    cover: a.cover || "",
    photoCount: a.photo_count ?? 0,
    updatedAt: a.updated_at,
    createdAt: a.created_at,
  };
}

function toPhotoView(p: PhotoItem): PhotoView {
  return {
    id: String(p.id),
    url: p.url,
    caption: p.caption || "",
    orientation: (p.orientation as PhotoOrientation) || "landscape",
    thumb: (p as PhotoItem & { thumb?: string }).thumb || null,
  };
}

function albumSignature(list: AlbumSummary[]): string {
  return list.map((a) => `${a.id}:${a.updatedAt}:${a.photoCount}:${a.cover}`).join("|");
}

function sortAlbums(list: AlbumSummary[]): AlbumSummary[] {
  return [...list].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

/** 首屏相册骨架 */
function AlbumSkeleton() {
  return (
    <div className="rounded-3xl border border-white/50 bg-white/40 p-4 dark:border-white/10 dark:bg-slate-900/40 md:p-5">
      <div className="aspect-[4/3] animate-pulse rounded-2xl bg-gradient-to-br from-slate-200/80 to-slate-300/50 dark:from-slate-700/60 dark:to-slate-800/50" />
      <div className="mt-4 h-4 w-1/3 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
      <div className="mt-2 h-3 w-2/3 animate-pulse rounded-full bg-slate-200/70 dark:bg-slate-700/70" />
    </div>
  );
}

export default function PhotoWallPage() {
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [openedId, setOpenedId] = useState<number | null>(null);
  const [photosByAlbum, setPhotosByAlbum] = useState<Record<number, PhotoView[]>>({});
  const [photosLoading, setPhotosLoading] = useState(false);
  const [photosError, setPhotosError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [admin, setAdmin] = useState<PhotoAdminInfo | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<"add" | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editAlbum, setEditAlbum] = useState<AlbumItem | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadAlbumId, setUploadAlbumId] = useState<number | null>(null);
  const [manageAlbum, setManageAlbum] = useState<AlbumItem | null>(null);
  const [sessionsOpen, setSessionsOpen] = useState(false);

  const albumsSigRef = useRef("");
  const photosRef = useRef<Record<number, PhotoView[]>>({});
  const loadingIdsRef = useRef<Set<number>>(new Set());
  const openedIdRef = useRef<number | null>(null);
  const openedSummaryRef = useRef<AlbumSummary | null>(null);

  const opened = useMemo(
    () => albums.find((a) => a.id === openedId) || openedSummaryRef.current,
    [albums, openedId]
  );
  const openedPhotos = openedId !== null ? photosByAlbum[openedId] || [] : [];

  /** 同步记录当前相册：请求可能先于 React 状态提交完成，用 ref 判断避免 loading 失效 */
  const setOpened = useCallback((album: AlbumSummary | null) => {
    openedIdRef.current = album?.id ?? null;
    openedSummaryRef.current = album;
    setOpenedId(album?.id ?? null);
  }, []);

  /** 只拉某个相册的照片；默认命中缓存则跳过，force 时强制刷新 */
  const loadPhotos = useCallback(async (albumId: number, force = false) => {
    if (!force && photosRef.current[albumId]) return;
    if (loadingIdsRef.current.has(albumId)) return;
    loadingIdsRef.current.add(albumId);
    const isOpen = () => openedIdRef.current === albumId;
    if (isOpen()) {
      setPhotosLoading(true);
      setPhotosError(null);
    }
    try {
      const list = await getAlbumPhotos(albumId);
      const views = list.map(toPhotoView);
      photosRef.current = { ...photosRef.current, [albumId]: views };
      setPhotosByAlbum((prev) => ({ ...prev, [albumId]: views }));
    } catch (err: unknown) {
      if (isOpen()) setPhotosError(err instanceof Error ? err.message : "照片加载失败");
    } finally {
      loadingIdsRef.current.delete(albumId);
      if (isOpen()) setPhotosLoading(false);
    }
  }, []);

  /** 只拉相册列表（1 个请求）；数据没变化时不动 state，避免无谓重渲染 */
  const loadAlbums = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setLoadError(null);
      }
      try {
        const list = sortAlbums((await getAlbums()).map(toAlbumSummary));
        const sig = albumSignature(list);
        if (!silent || sig !== albumsSigRef.current) {
          albumsSigRef.current = sig;
          setAlbums(list);
          const curId = openedIdRef.current;
          if (curId !== null) {
            const prev = openedSummaryRef.current;
            const fresh = list.find((a) => a.id === curId) || null;
            setOpened(fresh);
            if (
              fresh &&
              (!prev ||
                fresh.updatedAt !== prev.updatedAt ||
                fresh.photoCount !== prev.photoCount)
            ) {
              void loadPhotos(fresh.id, true);
            }
          }
        }
        setLoadError(null);
      } catch (err: unknown) {
        if (!silent) setLoadError(err instanceof Error ? err.message : "相册加载失败，请刷新重试");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [loadPhotos, setOpened]
  );

  useEffect(() => {
    void loadAlbums();
    photoAdminMe()
      .then((res) => setAdmin(res.authenticated ? res.admin : null))
      .catch(() => setAdmin(null));
  }, [loadAlbums]);

  // 可见性 / 回前台 / bfcache 恢复时轻量同步；45 秒轮询只拉列表，改了才刷新
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") void loadAlbums(true);
    };
    const onResume = () => void loadAlbums(true);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("yxl:resume", onResume);
    const timer = window.setInterval(sync, 45000);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("yxl:resume", onResume);
      window.clearInterval(timer);
    };
  }, [loadAlbums]);

  /** 预热缩略图：悬停或空闲时把前若干张缩略图拉进浏览器缓存，打开相册即显 */
  const warmAlbumThumbs = useCallback((photos: PhotoView[], limit = 12) => {
    if (typeof window === "undefined") return;
    photos.slice(0, limit).forEach((photo) => {
      const src = photo.thumb || photoThumbUrl(photo.url);
      if (!src) return;
      const img = new Image();
      img.decoding = "async";
      img.src = src;
    });
  }, []);

  const prefetchAlbum = useCallback(
    async (albumId: number) => {
      await loadPhotos(albumId);
      const list = photosRef.current[albumId];
      if (list?.length) warmAlbumThumbs(list);
    },
    [loadPhotos, warmAlbumThumbs]
  );

  // 空闲时预热第一个相册（尊重省流量模式；每个相册只预热一次）
  const warmedRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    if (albums.length === 0) return;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return;
    const first = albums[0];
    if (warmedRef.current.has(first.id)) return;
    warmedRef.current.add(first.id);
    const run = () => {
      void prefetchAlbum(first.id);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(run, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 1200);
    return () => window.clearTimeout(timer);
  }, [albums, prefetchAlbum]);

  const openAlbum = useCallback(
    (album: AlbumSummary) => {
      setOpened(album);
      setPhotosError(null);
      if (!photosRef.current[album.id]) setPhotosLoading(true);
      void loadPhotos(album.id);
    },
    [loadPhotos, setOpened]
  );

  const closeAlbum = useCallback(() => {
    setOpened(null);
    setPhotosLoading(false);
    setLightboxIndex(null);
  }, [setOpened]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadAlbums(true);
      const cur = openedSummaryRef.current;
      if (cur) await loadPhotos(cur.id, true);
    } finally {
      setRefreshing(false);
    }
  }, [loadAlbums, loadPhotos]);

  const requestAddPhoto = useCallback(() => {
    if (!admin) {
      setPendingAction("add");
      setLoginOpen(true);
      return;
    }
    if (albums.length === 0) {
      setCreateOpen(true);
      return;
    }
    setUploadAlbumId(openedId ?? albums[0].id);
    setUploadOpen(true);
  }, [admin, albums, openedId]);

  const handleLoginSuccess = useCallback(async () => {
    const res = await photoAdminMe().catch(() => null);
    setAdmin(res?.authenticated ? res.admin : null);
    setLoginOpen(false);
    if (pendingAction === "add") {
      if (albums.length === 0) {
        setCreateOpen(true);
      } else {
        setUploadAlbumId(openedId ?? albums[0].id);
        setUploadOpen(true);
      }
    }
    setPendingAction(null);
  }, [albums, openedId, pendingAction]);

  const handleLogout = useCallback(async () => {
    await photoAdminLogout().catch(() => undefined);
    setAdmin(null);
    setSessionsOpen(false);
    setManageAlbum(null);
    setUploadOpen(false);
  }, []);

  const handleAlbumSaved = useCallback(
    async (saved: AlbumItem) => {
      setCreateOpen(false);
      setEditAlbum(null);
      const summary = toAlbumSummary(saved);
      setAlbums((prev) => {
        const next = sortAlbums([summary, ...prev.filter((a) => a.id !== summary.id)]);
        albumsSigRef.current = albumSignature(next);
        return next;
      });
      // 新建/保存后直接打开该相册，方便马上上传
      setOpened(summary);
      setPhotosLoading(!photosRef.current[saved.id]);
      setPhotosError(null);
      void loadPhotos(saved.id);
      await loadAlbums(true);
    },
    [loadAlbums, loadPhotos, setOpened]
  );

  const handleDeleteAlbum = useCallback(async () => {
    if (!editAlbum) return;
    if (!window.confirm(`确定删除相册「${editAlbum.title}」及其中的全部照片吗？此操作不可恢复。`)) return;
    await deleteAlbumApi(editAlbum.id).catch(() => undefined);
    const id = editAlbum.id;
    setEditAlbum(null);
    setAlbums((prev) => {
      const next = prev.filter((a) => a.id !== id);
      albumsSigRef.current = albumSignature(next);
      return next;
    });
    if (openedIdRef.current === id) setOpened(null);
    delete photosRef.current[id];
    await loadAlbums(true);
  }, [editAlbum, loadAlbums]);

  const handleUploadDone = useCallback(
    async (albumId: number, created: PhotoItem[], fresh: AlbumItem | null) => {
      setUploadOpen(false);
      if (created.length) {
        const views = created.map(toPhotoView);
        const merged = [...views, ...(photosRef.current[albumId] || [])];
        photosRef.current = { ...photosRef.current, [albumId]: merged };
        setPhotosByAlbum((prev) => ({ ...prev, [albumId]: merged }));
      }
      if (fresh) {
        const summary = toAlbumSummary(fresh);
        setAlbums((prev) => {
          const next = sortAlbums([summary, ...prev.filter((a) => a.id !== albumId)]);
          albumsSigRef.current = albumSignature(next);
          return next;
        });
      } else if (!photosRef.current[albumId]) {
        await loadPhotos(albumId, true);
      }
      const summary =
        fresh ? toAlbumSummary(fresh) : albums.find((a) => a.id === albumId) || null;
      if (summary) setOpened(summary);
      setPhotosLoading(false);
      setPhotosError(null);
      void loadAlbums(true);
    },
    [albums, loadAlbums, loadPhotos, setOpened]
  );

  const handleManageChanged = useCallback(() => {
    const albumId = manageAlbum?.id;
    void loadAlbums(true);
    if (albumId) void loadPhotos(albumId, true);
  }, [loadAlbums, loadPhotos, manageAlbum]);

  const lightboxPhotos = openedId !== null ? photosByAlbum[openedId] || [] : [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-12">
      {/* 页头 */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mb-6 md:mb-10 flex flex-wrap items-start justify-between gap-3 md:gap-4"
      >
        <div>
          <div className="mb-1 flex items-center gap-2 md:mb-2 md:gap-3">
            <Camera className="h-5 w-5 text-sky-500 md:h-7 md:w-7" />
            <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100 md:text-3xl">照片墙</h1>
          </div>
          <p className="ml-7 text-sm text-slate-600 dark:text-slate-300 md:ml-10 md:text-base">
            用照片记录生活的每一个瞬间
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {admin && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" /> 管理员 · {admin.display_name}
            </span>
          )}
          {admin && (
            <>
              <button
                type="button"
                data-testid="create-album"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/50 bg-white/60 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:text-sky-600 dark:border-white/10 dark:bg-slate-800/60 dark:text-slate-300"
              >
                <Plus className="h-3.5 w-3.5" /> 新建相册
              </button>
              <button
                type="button"
                onClick={() => setSessionsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/50 bg-white/60 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:text-sky-600 dark:border-white/10 dark:bg-slate-800/60 dark:text-slate-300"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> 登录设备
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/50 bg-white/60 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:text-rose-500 dark:border-white/10 dark:bg-slate-800/60 dark:text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" /> 退出
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="refresh-albums"
            onClick={refreshAll}
            disabled={refreshing}
            title="刷新相册"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/50 bg-white/60 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:text-sky-600 disabled:opacity-50 dark:border-white/10 dark:bg-slate-800/60 dark:text-slate-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> 刷新
          </button>
          <motion.button
            type="button"
            data-testid="add-photo"
            whileTap={{ scale: 0.96 }}
            onClick={requestAddPhoto}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2 text-xs font-medium text-white shadow-lg shadow-sky-500/20 transition-colors hover:bg-sky-600 md:text-sm"
          >
            <ImagePlus className="h-4 w-4" /> 添加照片
          </motion.button>
        </div>
      </motion.div>

      {admin && (
        <p className="mb-3 text-[11px] text-slate-400 dark:text-slate-500 md:mb-5 md:text-xs">
          已登录：可新建相册、批量上传、拖动排序。访客只能浏览，不会出现编辑入口。
        </p>
      )}

      {/* 相册列表 */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-6">
          <AlbumSkeleton />
          <AlbumSkeleton />
          <AlbumSkeleton />
        </div>
      ) : loadError && albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center md:py-28">
          <AlertCircle className="h-9 w-9 text-rose-400/80" />
          <p className="text-sm text-slate-500 dark:text-slate-400">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadAlbums()}
            className="inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2 text-xs font-medium text-white hover:bg-sky-600"
          >
            <RefreshCw className="h-3.5 w-3.5" /> 重新加载
          </button>
        </div>
      ) : albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 md:py-28">
          <Camera className="mb-3 h-8 w-8 opacity-40 md:mb-4 md:h-12 md:w-12" />
          <p className="text-sm md:text-base">{admin ? "还没有相册，新建一个开始记录" : "暂无相册"}</p>
          {admin && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2 text-xs font-medium text-white hover:bg-sky-600"
            >
              <Plus className="h-4 w-4" /> 新建相册
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 md:gap-6">
          {albums.map((album) => (
            <AlbumCard
              key={album.id}
              album={album}
              onOpen={() => openAlbum(album)}
              onPrefetch={() => void prefetchAlbum(album.id)}
            />
          ))}
        </div>
      )}

      {loadError && albums.length > 0 && (
        <p className="mt-4 text-center text-[11px] text-rose-400">同步失败：{loadError}</p>
      )}

      {/* 相册查看器 */}
      <AlbumViewer
        open={Boolean(opened)}
        album={opened}
        photos={openedPhotos}
        loading={photosLoading || (openedPhotos.length === 0 && (opened?.photoCount ?? 0) > 0 && !photosError)}
        error={photosError}
        isAdmin={Boolean(admin)}
        escapeDisabled={lightboxIndex !== null}
        onClose={closeAlbum}
        onRetry={() => opened && void loadPhotos(opened.id, true)}
        onOpenPhoto={(index) => setLightboxIndex(index)}
        onUpload={() => {
          if (!opened) return;
          setUploadAlbumId(opened.id);
          setUploadOpen(true);
        }}
        onManage={() => {
          if (!opened) return;
          const raw = albums.find((a) => a.id === opened.id);
          if (raw) {
            setManageAlbum({
              id: raw.id,
              title: raw.title,
              description: raw.description,
              cover: raw.cover,
              photo_count: raw.photoCount,
              sort: 0,
              created_at: raw.createdAt || raw.updatedAt,
              updated_at: raw.updatedAt,
            });
          }
        }}
        onEdit={() => {
          if (!opened) return;
          const raw = albums.find((a) => a.id === opened.id);
          if (raw) {
            setEditAlbum({
              id: raw.id,
              title: raw.title,
              description: raw.description,
              cover: raw.cover,
              photo_count: raw.photoCount,
              sort: 0,
              created_at: raw.createdAt || raw.updatedAt,
              updated_at: raw.updatedAt,
            });
          }
        }}
      />

      {/* 灯箱 */}
      <Lightbox
        photos={lightboxPhotos}
        index={lightboxIndex ?? 0}
        open={lightboxIndex !== null && lightboxPhotos.length > 0}
        onClose={() => setLightboxIndex(null)}
        onPrev={() =>
          setLightboxIndex((i) =>
            i === null ? null : (i - 1 + lightboxPhotos.length) % lightboxPhotos.length
          )
        }
        onNext={() =>
          setLightboxIndex((i) => (i === null ? null : (i + 1) % lightboxPhotos.length))
        }
      />

      {/* 弹窗 */}
      <PhotoAdminLoginModal
        open={loginOpen}
        onClose={() => {
          setLoginOpen(false);
          setPendingAction(null);
        }}
        onSuccess={handleLoginSuccess}
      />

      <AlbumFormModal
        open={createOpen || Boolean(editAlbum)}
        album={editAlbum}
        onClose={() => {
          setCreateOpen(false);
          setEditAlbum(null);
        }}
        onSaved={handleAlbumSaved}
        onDelete={editAlbum ? handleDeleteAlbum : undefined}
      />

      <PhotoUploadModal
        open={uploadOpen}
        albums={albums.map((a) => ({
          id: a.id,
          title: a.title,
          description: a.description,
          cover: a.cover,
          photo_count: a.photoCount,
          sort: 0,
          created_at: a.createdAt || a.updatedAt,
          updated_at: a.updatedAt,
        }))}
        initialAlbumId={uploadAlbumId}
        onClose={() => setUploadOpen(false)}
        onAlbumCreated={(created) => {
          const summary = toAlbumSummary(created);
          setAlbums((prev) => {
            const next = sortAlbums([summary, ...prev.filter((a) => a.id !== summary.id)]);
            albumsSigRef.current = albumSignature(next);
            return next;
          });
          setCreateOpen(false);
        }}
        onDone={handleUploadDone}
      />

      <PhotoManagerModal
        open={Boolean(manageAlbum)}
        album={manageAlbum}
        onClose={() => setManageAlbum(null)}
        onChanged={handleManageChanged}
      />

      <DeviceSessionsModal
        open={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        onLoggedOut={() => {
          setAdmin(null);
          setSessionsOpen(false);
          setManageAlbum(null);
          setUploadOpen(false);
        }}
      />
    </div>
  );
}

export const dynamic = "force-dynamic";
