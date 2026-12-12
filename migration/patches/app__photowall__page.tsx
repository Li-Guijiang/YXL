"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Camera, ImagePlus, LogOut, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import AlbumCard from "@/components/photos/AlbumCard";
import type { Album } from "@/components/photos/AlbumCard";
import Lightbox from "@/components/photos/Lightbox";
import type { Photo } from "@/data/photos";
import {
  getAlbums,
  getAlbumPhotos,
  photoAdminMe,
  photoAdminLogout,
  deleteAlbum as deleteAlbumApi,
  type AlbumItem,
  type PhotoAdminInfo,
} from "@/app/api";
import {
  AlbumFormModal,
  DeviceSessionsModal,
  PhotoAdminLoginModal,
  PhotoManagerModal,
  PhotoUploadModal,
} from "@/components/photos/PhotoAdminModals";

export default function PhotoWallPage() {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [rawAlbums, setRawAlbums] = useState<AlbumItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [currentPhotos, setCurrentPhotos] = useState<Photo[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const expandedRef = useRef<HTMLDivElement>(null);

  const [admin, setAdmin] = useState<PhotoAdminInfo | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<"add" | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editAlbum, setEditAlbum] = useState<AlbumItem | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadAlbumId, setUploadAlbumId] = useState<number | null>(null);
  const [manageAlbum, setManageAlbum] = useState<AlbumItem | null>(null);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadAlbums = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await getAlbums();
      list.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
      const results = await Promise.all(
        list.map(async (album) => {
          const photos = await getAlbumPhotos(album.id);
          return {
            id: album.id,
            title: album.title,
            description: album.description,
            cover: album.cover,
            updatedAt: album.updated_at,
            photoCount: album.photo_count,
            photos: photos.map((p) => ({
              id: String(p.id),
              url: p.url,
              caption: p.caption,
              orientation: (p.orientation as Photo["orientation"]) || "landscape",
            })),
          };
        })
      );
      setRawAlbums(list);
      setAlbums(results);
    } catch {
      setAlbums([]);
      setRawAlbums([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlbums();
    photoAdminMe()
      .then((res) => setAdmin(res.authenticated ? res.admin : null))
      .catch(() => setAdmin(null));
  }, [loadAlbums]);

  // 从其他标签页或后台返回时同步一次，避免看到旧相册列表
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void loadAlbums(true);
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [loadAlbums]);

  useEffect(() => {
    if (expandedId === null) return;
    const handler = (e: MouseEvent) => {
      if (lightboxOpen) return;
      if (expandedRef.current && !expandedRef.current.contains(e.target as Node)) {
        setExpandedId(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [expandedId, lightboxOpen]);

  const openLightbox = (photos: Photo[], index: number) => {
    setCurrentPhotos(photos);
    setCurrentIndex(index);
    setLightboxOpen(true);
  };

  const requestAddPhoto = () => {
    if (!admin) {
      setPendingAction("add");
      setLoginOpen(true);
      return;
    }
    if (rawAlbums.length === 0) {
      setCreateOpen(true);
      return;
    }
    setUploadAlbumId(rawAlbums[0].id);
    setUploadOpen(true);
  };

  const handleLoginSuccess = async () => {
    const res = await photoAdminMe();
    setAdmin(res.authenticated ? res.admin : null);
    setLoginOpen(false);
    if (pendingAction === "add") {
      if (rawAlbums.length === 0) {
        setCreateOpen(true);
      } else {
        setUploadAlbumId(rawAlbums[0].id);
        setUploadOpen(true);
      }
    }
    setPendingAction(null);
  };

  const handleLogout = async () => {
    await photoAdminLogout();
    setAdmin(null);
    setSessionsOpen(false);
    setManageAlbum(null);
    setUploadOpen(false);
  };

  const refreshAlbums = async () => {
    setRefreshing(true);
    try {
      await loadAlbums(true);
    } finally {
      setRefreshing(false);
    }
  };

  const focusAlbum = (albumId: number) => {
    setExpandedId(albumId);
    window.setTimeout(() => {
      document.getElementById(`album-${albumId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 320);
  };

  const handleDeleteAlbum = async () => {
    if (!editAlbum) return;
    if (!window.confirm(`确定删除相册「${editAlbum.title}」及其中的全部照片吗？此操作不可恢复。`)) return;
    await deleteAlbumApi(editAlbum.id);
    setEditAlbum(null);
    await loadAlbums(true);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-12">
      {/* 页头 */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-6 md:mb-12 flex flex-wrap items-start justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2 md:gap-3 mb-1 md:mb-2">
            <Camera className="w-5 h-5 md:w-7 md:h-7 text-sky-500" />
            <h1 className="text-xl md:text-3xl font-bold text-slate-800 dark:text-slate-100">照片墙</h1>
          </div>
          <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 ml-7 md:ml-10">用照片记录生活的每一个瞬间</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {admin && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs">
              <ShieldCheck className="w-3.5 h-3.5" /> 管理员 · {admin.display_name}
            </span>
          )}
          {admin && (
            <>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-slate-800/60 border border-white/50 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> 新建相册
              </button>
              <button
                type="button"
                onClick={() => setSessionsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-slate-800/60 border border-white/50 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> 登录设备
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-slate-800/60 border border-white/50 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" /> 退出
              </button>
            </>
          )}
          <button
            type="button"
            onClick={refreshAlbums}
            disabled={refreshing}
            title="刷新相册"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-slate-800/60 border border-white/50 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 hover:text-sky-600 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} /> 刷新
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={requestAddPhoto}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-sky-500 text-white text-xs md:text-sm font-medium shadow-lg shadow-sky-500/20 hover:bg-sky-600 transition-colors"
          >
            <ImagePlus className="w-4 h-4" /> 添加照片
          </motion.button>
        </div>
      </motion.div>

      {admin && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mb-4 md:mb-6 text-[11px] md:text-xs text-slate-400"
        >
          已登录，可新建相册、批量上传照片、拖动调整排序。访客只能浏览，不能修改。
        </motion.p>
      )}

      {/* 加载状态 */}
      {loading ? (
        <div className="flex items-center justify-center py-20 md:py-32">
          <div className="w-6 h-6 md:w-8 md:h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 md:py-32 text-slate-400">
          <Camera className="w-8 h-8 md:w-12 md:h-12 mb-3 md:mb-4 opacity-40" />
          <p className="text-sm md:text-base">{admin ? "还没有相册，新建一个开始记录" : "暂无相册"}</p>
          {admin && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-sky-500 text-white text-xs font-medium hover:bg-sky-600"
            >
              <Plus className="w-4 h-4" /> 新建相册
            </button>
          )}
        </div>
      ) : (
        /* 相册网格 */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6 select-none">
          {albums.map((album, albumIndex) => {
            const isExpanded = expandedId === album.id;
            const raw = rawAlbums.find((a) => a.id === album.id) || null;

            return (
              <motion.div
                layout
                key={album.id}
                id={`album-${album.id}`}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: albumIndex * 0.06 }}
                className={isExpanded ? "sm:col-span-2 lg:col-span-3" : ""}
              >
                <div ref={isExpanded ? expandedRef : undefined}>
                  <AlbumCard
                    album={album}
                    isExpanded={isExpanded}
                    onToggle={() => setExpandedId((prev) => (prev === album.id ? null : album.id))}
                    onPhotoClick={openLightbox}
                    isAdmin={Boolean(admin)}
                    onEditAlbum={() => raw && setEditAlbum(raw)}
                    onUploadPhoto={() => {
                      if (!raw) return;
                      setUploadAlbumId(raw.id);
                      setUploadOpen(true);
                    }}
                    onManagePhotos={() => raw && setManageAlbum(raw)}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* 灯箱 */}
      <Lightbox
        photos={currentPhotos}
        index={currentIndex}
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        onPrev={() => setCurrentIndex((i) => (i - 1 + currentPhotos.length) % currentPhotos.length)}
        onNext={() => setCurrentIndex((i) => (i + 1) % currentPhotos.length)}
      />

      {/* 管理员登录 */}
      <PhotoAdminLoginModal open={loginOpen} onClose={() => { setLoginOpen(false); setPendingAction(null); }} onSuccess={handleLoginSuccess} />

      {/* 新建 / 编辑相册 */}
      <AlbumFormModal
        open={createOpen || Boolean(editAlbum)}
        album={editAlbum}
        onClose={() => { setCreateOpen(false); setEditAlbum(null); }}
        onSaved={async (saved) => {
          setCreateOpen(false);
          setEditAlbum(null);
          await loadAlbums(true);
          focusAlbum(saved.id);
        }}
        onDelete={editAlbum ? handleDeleteAlbum : undefined}
      />

      {/* 上传照片 */}
      <PhotoUploadModal
        open={uploadOpen}
        albums={rawAlbums}
        initialAlbumId={uploadAlbumId}
        onClose={() => setUploadOpen(false)}
        onAlbumCreated={() => void loadAlbums(true)}
        onDone={async (albumId) => {
          setUploadOpen(false);
          await loadAlbums(true);
          focusAlbum(albumId);
        }}
      />

      {/* 管理照片 */}
      <PhotoManagerModal
        open={Boolean(manageAlbum)}
        album={manageAlbum}
        onClose={() => setManageAlbum(null)}
        onChanged={() => loadAlbums(true)}
      />

      {/* 登录设备 */}
      <DeviceSessionsModal
        open={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        onLoggedOut={() => { setAdmin(null); setSessionsOpen(false); setManageAlbum(null); setUploadOpen(false); }}
      />
    </div>
  );
}

export const dynamic = "force-dynamic";
