"use client";

import { useEffect, useRef, useState } from "react";
import { photoThumbUrl } from "./imageUrls";
import type { PhotoView } from "./types";

const RATIO: Record<string, string> = {
  landscape: "4 / 3",
  portrait: "3 / 4",
  square: "1 / 1",
};

interface PhotoCardProps {
  photo: PhotoView;
  /** 首屏可见的照片优先加载，其余懒加载 */
  priority?: boolean;
  onClick: () => void;
}

/**
 * 相册里的单张照片卡片。
 * 用 720p 缩略图渲染网格，骨架占位 + 淡入，命中缓存时通过 ref 兜底避免一直透明。
 */
export default function PhotoCard({ photo, priority = false, onClick }: PhotoCardProps) {
  const fallback = photo.url;
  const thumb = photo.thumb || photoThumbUrl(photo.url) || fallback;
  const [src, setSrc] = useState(thumb);
  const [loaded, setLoaded] = useState(false);
  const [triedFallback, setTriedFallback] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setSrc(photo.thumb || photoThumbUrl(photo.url) || photo.url);
    setLoaded(false);
    setTriedFallback(false);
  }, [photo.thumb, photo.url]);

  // 图片可能命中缓存：onLoad 不一定触发，挂载后主动检查一次
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, [src]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={photo.caption || "查看照片"}
      data-testid="photo-card"
      className="group relative block w-full rounded-xl md:rounded-2xl bg-white dark:bg-slate-800 p-1.5 md:p-2 pb-6 md:pb-7 text-left shadow-md shadow-slate-900/5 dark:shadow-black/20 ring-1 ring-black/5 dark:ring-white/10 transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
    >
      <div
        className="relative overflow-hidden rounded-lg bg-slate-200/70 dark:bg-slate-700/50"
        style={{ aspectRatio: RATIO[photo.orientation] || RATIO.landscape }}
      >
        {!loaded && (
          <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-200 via-slate-100 to-slate-300/70 dark:from-slate-700 dark:via-slate-700/70 dark:to-slate-800" />
        )}
        <img
          ref={imgRef}
          src={src}
          alt={photo.caption || "照片"}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => {
            if (!triedFallback && src !== fallback) {
              setTriedFallback(true);
              setSrc(fallback);
            } else {
              setLoaded(true);
            }
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      </div>
      {photo.caption && (
        <span className="absolute inset-x-2 bottom-1.5 truncate text-center font-serif text-[11px] italic leading-4 text-slate-400">
          {photo.caption}
        </span>
      )}
    </button>
  );
}
