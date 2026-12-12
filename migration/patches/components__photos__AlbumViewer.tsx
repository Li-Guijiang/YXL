"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ImagePlus,
  Pencil,
  RefreshCw,
  Settings2,
  X,
} from "lucide-react";
import PhotoCard from "./PhotoCard";
import { formatAlbumDate } from "./imageUrls";
import type { AlbumSummary, PhotoView } from "./types";

interface AlbumViewerProps {
  open: boolean;
  album: AlbumSummary | null;
  photos: PhotoView[];
  loading: boolean;
  error: string | null;
  isAdmin: boolean;
  /** 灯箱打开时禁用 ESC 关闭，避免一次 ESC 同时关掉灯箱和相册 */
  escapeDisabled?: boolean;
  onClose: () => void;
  onRetry: () => void;
  onOpenPhoto: (index: number) => void;
  onUpload: () => void;
  onManage: () => void;
  onEdit: () => void;
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:gap-4 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="aspect-[4/3] animate-pulse rounded-xl bg-slate-200/80 p-1.5 dark:bg-slate-800/80 md:rounded-2xl md:p-2"
        >
          <div className="h-full w-full rounded-lg bg-gradient-to-br from-slate-300/70 to-slate-200/50 dark:from-slate-700/70 dark:to-slate-800/50" />
        </div>
      ))}
    </div>
  );
}

/**
 * 相册查看器：整层浮层展示某个相册，相册网格不被挤动，
 * 打开/关闭只做 transform + opacity 动画，照片按需懒加载缩略图。
 */
export default function AlbumViewer({
  open,
  album,
  photos,
  loading,
  error,
  isAdmin,
  escapeDisabled = false,
  onClose,
  onRetry,
  onOpenPhoto,
  onUpload,
  onManage,
  onEdit,
}: AlbumViewerProps) {
  // 照片还没到位但相册本身有照片时，继续显示骨架屏，避免误报「还没有照片」
  const effectiveLoading =
    loading || (photos.length === 0 && (album?.photoCount ?? 0) > 0 && !error);
  const photoCount = photos.length > 0 ? photos.length : album?.photoCount ?? 0;

  // 打开时锁定背景滚动 + ESC 关闭
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !escapeDisabled) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, escapeDisabled]);

  return (
    <AnimatePresence>
      {open && album && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[9990] flex items-end justify-center sm:items-center sm:p-6"
        >
          <div
            className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.985 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="relative flex h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/40 bg-white/90 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-slate-950/90 sm:h-[88vh] sm:max-w-6xl sm:rounded-3xl"
          >
            {/* 头部 */}
            <div className="flex shrink-0 items-start gap-3 border-b border-slate-200/60 px-4 py-3.5 dark:border-white/10 md:px-7 md:py-5">
              <button
                type="button"
                onClick={onClose}
                aria-label="返回相册列表" data-testid="album-back"
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900/5 text-slate-600 transition-colors hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <h2 className="truncate text-lg font-bold text-slate-800 dark:text-white md:text-xl">
                    {album.title}
                  </h2>
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {photoCount} 张 · {formatAlbumDate(album.updatedAt)} 更新
                  </span>
                </div>
                {album.description && (
                  <p className="mt-1 line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400 md:text-xs">
                    {album.description}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={onUpload}
                      data-testid="album-upload" className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-sky-500 px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-sky-500/25 transition-colors hover:bg-sky-600"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">添加照片</span>
                    </button>
                    <button
                      type="button"
                      onClick={onManage}
                      title="管理照片"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-slate-900/5 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:text-sky-600 dark:bg-white/10 dark:text-slate-200"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">管理</span>
                    </button>
                    <button
                      type="button"
                      onClick={onEdit}
                      title="编辑相册"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-slate-900/5 px-3 py-1.5 text-xs text-slate-600 transition-colors hover:text-sky-600 dark:bg-white/10 dark:text-slate-200"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">编辑</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭" data-testid="album-close"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/5 text-slate-500 transition-colors hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 内容 */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-7 md:py-6">
              {effectiveLoading && <SkeletonGrid />}

              {!effectiveLoading && error && (
                <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
                  <p className="text-sm text-rose-500">{error}</p>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2 text-xs font-medium text-white hover:bg-sky-600"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> 重新加载
                  </button>
                </div>
              )}

              {!effectiveLoading && !error && photos.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-3 py-24 text-slate-400">
                  <ImagePlus className="h-10 w-10 opacity-40" />
                  <p className="text-sm">这个相册还没有照片</p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onUpload}
                      className="inline-flex items-center gap-1.5 rounded-full bg-sky-500 px-4 py-2 text-xs font-medium text-white hover:bg-sky-600"
                    >
                      <ImagePlus className="h-3.5 w-3.5" /> 上传第一张
                    </button>
                  )}
                </div>
              )}

              {!effectiveLoading && !error && photos.length > 0 && (
                <div data-testid="album-photo-grid" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:gap-4 lg:grid-cols-4">
                  {photos.map((photo, index) => (
                    <PhotoCard
                      key={photo.id}
                      photo={photo}
                      priority={index < 6}
                      onClick={() => onOpenPhoto(index)}
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
