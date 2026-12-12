"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ChevronLeft, ChevronRight } from "lucide-react";
import { photoThumbUrl } from "./imageUrls";
import type { PhotoView } from "./types";

interface LightboxProps {
  photos: PhotoView[];
  index: number;
  open: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

/**
 * 大图灯箱：先用 720p 缩略图铺底，原图加载完成后淡入；
 * 切换时预加载前后两张，翻页不卡顿。
 */
export default function Lightbox({ photos, index, open, onClose, onPrev, onNext }: LightboxProps) {
  const photo = photos[index];
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const thumb = photo ? photo.thumb || photoThumbUrl(photo.url) || photo.url : null;

  useEffect(() => {
    setLoaded(false);
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, [photo?.url, index]);

  // 预加载相邻照片，翻页即显
  useEffect(() => {
    if (!open || photos.length < 2) return;
    [index - 1, index + 1].forEach((i) => {
      const p = photos[(i + photos.length) % photos.length];
      if (p) {
        const img = new Image();
        img.src = p.url;
      }
    });
  }, [open, index, photos]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onPrev();
      if (e.key === "ArrowRight") onNext();
    },
    [open, onClose, onPrev, onNext]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && photo && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          onClick={onClose}
        >
          <div className="absolute inset-0 bg-black/88 backdrop-blur-sm" />

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="absolute right-4 top-4 z-20 rounded-full bg-white/10 p-2.5 text-white/80 transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPrev();
                }}
                aria-label="上一张"
                className="absolute left-3 z-20 rounded-full bg-white/10 p-2.5 text-white/80 transition-colors hover:bg-white/20 md:left-6"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNext();
                }}
                aria-label="下一张"
                className="absolute right-3 z-20 rounded-full bg-white/10 p-2.5 text-white/80 transition-colors hover:bg-white/20 md:right-6"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          <motion.div
            key={photo.id}
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 flex max-h-[86vh] max-w-[92vw] items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 缩略图铺底，避免原图加载时黑屏 */}
            <img
              src={thumb || photo.url}
              alt=""
              aria-hidden
              className={`absolute inset-0 h-full w-full rounded-xl object-contain blur-lg transition-opacity duration-300 ${
                loaded ? "opacity-0" : "opacity-60"
              }`}
            />
            <img
              ref={imgRef}
              src={photo.url}
              alt={photo.caption || "照片"}
              decoding="async"
              draggable={false}
              onLoad={() => setLoaded(true)}
              className={`relative max-h-[86vh] w-auto max-w-[92vw] rounded-xl object-contain shadow-2xl transition-opacity duration-300 ${
                loaded ? "opacity-100" : "opacity-0"
              }`}
            />
            {photo.caption && (
              <div className="absolute -bottom-9 left-0 right-0 text-center">
                <span className="font-serif text-sm italic text-white/70">{photo.caption}</span>
              </div>
            )}
          </motion.div>

          {photos.length > 1 && (
            <div className="absolute bottom-4 left-0 right-0 z-20 text-center">
              <span className="text-sm text-white/50">
                {index + 1} / {photos.length}
              </span>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
