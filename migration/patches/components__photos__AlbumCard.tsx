"use client";

import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { Camera, Pencil, Plus, Settings2 } from "lucide-react";
import PhotoCard from "./PhotoCard";
import type { Photo } from "@/data/photos";

export interface Album {
  id: number;
  title: string;
  description?: string;
  cover?: string;
  updatedAt: string;
  photoCount: number;
  photos: Photo[];
}

const STACK_ANGLES = [-4, 0, 3];
const FAN_ANGLES = [-12, 0, 12];
const FAN_Y = [-4, -10, -4];

interface AlbumCardProps {
  album: Album;
  isExpanded: boolean;
  onToggle: () => void;
  onPhotoClick: (photos: Photo[], index: number) => void;
  isAdmin?: boolean;
  onEditAlbum?: (album: Album) => void;
  onUploadPhoto?: (album: Album) => void;
  onManagePhotos?: (album: Album) => void;
}

export default function AlbumCard({
  album,
  isExpanded,
  onToggle,
  onPhotoClick,
  isAdmin = false,
  onEditAlbum,
  onUploadPhoto,
  onManagePhotos,
}: AlbumCardProps) {
  const coverPhoto = album.cover ? album.photos.find((p) => p.url === album.cover) : undefined;
  const otherPhotos = album.photos.filter((p) => p.url !== coverPhoto?.url).slice(0, 2);
  const covers = coverPhoto ? [...otherPhotos, coverPhoto] : album.photos.slice(0, 3);

  return (
    <div
      className="rounded-3xl overflow-hidden cursor-pointer"
      onClick={onToggle}
    >
      {/* 封面区域 */}
      <div className="relative px-4 pt-4 pb-3 md:px-6 md:pt-6 md:pb-4">
        {/* 堆叠照片 */}
        <motion.div
          className="relative h-36 md:h-48 mx-auto max-w-[200px] md:max-w-[260px]"
          initial="rest"
          animate={isExpanded ? "hover" : "rest"}
          whileHover="hover"
        >
          {covers.length === 0 && (
            <div className="absolute inset-0 rounded-xl border border-dashed border-sky-400/40 bg-gradient-to-br from-sky-500/10 to-indigo-500/10 flex flex-col items-center justify-center text-sky-500/70">
              <Camera className="w-8 h-8 mb-2" />
              <span className="text-[11px]">还没有照片</span>
            </div>
          )}
          {covers.map((photo, i) => (
            <motion.div
              key={photo.id}
              className="absolute inset-0"
              style={{ zIndex: i + 1 }}
              variants={{
                rest: {
                  rotate: STACK_ANGLES[i] ?? 0,
                  y: i * 12,
                  scale: 1 - i * 0.04,
                  zIndex: i + 1,
                },
                hover: {
                  rotate: FAN_ANGLES[i] ?? 0,
                  y: FAN_Y[i] ?? 0,
                  scale: i === 1 ? 1 : 0.95,
                },
              }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
            >
              <div className="relative w-full h-full rounded-xl overflow-hidden shadow-lg ring-1 ring-black/5 dark:ring-white/10">
                <Image
                  src={photo.url}
                  alt={photo.caption || album.title}
                  fill
                  className="object-cover"
                  sizes="260px"
                />
              </div>
            </motion.div>
          ))}

          {/* 照片数量徽标 */}
          <div className="absolute -bottom-2 right-0 z-20 px-2 py-0.5 md:px-2.5 rounded-full bg-sky-500 text-white text-[10px] md:text-xs font-bold shadow-lg shadow-sky-500/30">
            {album.photoCount} 张
          </div>
        </motion.div>

        {/* 相册信息 */}
        <div className="mt-4 md:mt-6 text-center">
          <h3 className="text-base md:text-lg font-bold text-slate-800 dark:text-slate-100">
            {album.title}
          </h3>
          {album.description && (
            <p className="text-[11px] md:text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 px-4">
              {album.description}
            </p>
          )}
          <p className="text-[10px] md:text-xs text-slate-500 dark:text-slate-400 mt-1">
            {album.updatedAt.replace("T", " ").slice(0, 19)}
          </p>
        </div>
      </div>

      {/* 展开的照片网格 */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="overflow-hidden"
          >
            <div className="px-4 pb-6 md:px-6">
              <div className="p-4 md:p-6 rounded-2xl">
                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onUploadPhoto?.(album); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500 text-white text-xs font-medium hover:bg-sky-600 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> 添加照片
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onManagePhotos?.(album); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-slate-700/60 text-slate-600 dark:text-slate-200 text-xs hover:text-sky-600 transition-colors"
                    >
                      <Settings2 className="w-3.5 h-3.5" /> 管理照片
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onEditAlbum?.(album); }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/60 dark:bg-slate-700/60 text-slate-600 dark:text-slate-200 text-xs hover:text-sky-600 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" /> 编辑相册
                    </button>
                    <span className="text-[10px] text-slate-400 ml-auto">管理员操作</span>
                  </div>
                )}
                {album.photos.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">
                    <Camera className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="text-xs">这个相册还没有照片</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-5">
                    {album.photos.map((photo, photoIndex) => (
                      <PhotoCard
                        key={photo.id}
                        photo={photo}
                        index={photoIndex}
                        onClick={() => onPhotoClick(album.photos, photoIndex)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
