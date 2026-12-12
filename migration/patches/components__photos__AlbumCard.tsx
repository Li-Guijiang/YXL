"use client";

import { Camera } from "lucide-react";
import { formatAlbumDate, photoThumbUrl } from "./imageUrls";
import type { AlbumSummary } from "./types";

interface AlbumCardProps {
  album: AlbumSummary;
  onOpen: () => void;
  /** 悬停预取相册照片，点开即显示 */
  onPrefetch?: () => void;
}

export default function AlbumCard({ album, onOpen, onPrefetch }: AlbumCardProps) {
  const cover = photoThumbUrl(album.cover) || album.cover;

  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerEnter={onPrefetch}
      onFocus={onPrefetch}
      className="group relative w-full rounded-3xl p-4 md:p-5 text-left bg-white/55 dark:bg-slate-900/45 border border-white/60 dark:border-white/10 backdrop-blur-xl shadow-lg shadow-slate-900/5 dark:shadow-black/20 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      aria-label={`打开相册 ${album.title}`}
      data-testid="album-card"
      data-album-title={album.title}
    >
      <div className="relative aspect-[4/3]">
        {/* 堆叠的相纸边缘 */}
        <div className="absolute inset-x-4 top-3 bottom-3 rotate-[-5deg] rounded-xl bg-white/85 dark:bg-slate-700/70 shadow-sm" />
        <div className="absolute inset-x-4 top-3 bottom-3 rotate-[3.5deg] rounded-xl bg-white/90 dark:bg-slate-700/85 shadow" />
        <div className="absolute inset-3 overflow-hidden rounded-xl bg-slate-200/70 dark:bg-slate-800/70 shadow-lg ring-1 ring-black/5 dark:ring-white/10">
          {album.cover ? (
            <img
              src={cover}
              alt={album.title}
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={(e) => {
                const t = e.currentTarget;
                if (t.src !== album.cover) t.src = album.cover;
              }}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-sky-500/60">
              <Camera className="h-8 w-8" />
              <span className="text-[11px]">还没有照片</span>
            </div>
          )}
          <span className="absolute right-2 top-2 rounded-full bg-sky-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
            {album.photoCount} 张
          </span>
        </div>
      </div>

      <div className="mt-3.5 px-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="truncate text-base font-bold text-slate-800 dark:text-slate-100 md:text-lg">
            {album.title}
          </h3>
          <span className="shrink-0 rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-600 opacity-0 transition-opacity duration-200 group-hover:opacity-100 dark:text-sky-300">
            打开相册
          </span>
        </div>
        {album.description && (
          <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400 md:text-xs">
            {album.description}
          </p>
        )}
        <p className="mt-1.5 text-[10px] text-slate-400 dark:text-slate-500 md:text-[11px]">
          {formatAlbumDate(album.updatedAt)} 更新
        </p>
      </div>
    </button>
  );
}
