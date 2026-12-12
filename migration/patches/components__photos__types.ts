export type PhotoOrientation = "landscape" | "portrait" | "square";

export interface PhotoView {
  id: string;
  url: string;
  caption: string;
  orientation: PhotoOrientation;
  /** 缩略图（720p WEBP），网格与封面使用 */
  thumb?: string | null;
}

export interface AlbumSummary {
  id: number;
  title: string;
  description: string;
  cover: string;
  photoCount: number;
  updatedAt: string;
  createdAt?: string;
}
