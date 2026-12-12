/**
 * 图片衍生地址约定：
 * - 相册上传：/yxl/uploads/photo_<hex>.webp → 缩略图 /yxl/uploads/photo_<hex>_t.webp
 * - 内置图集：/yxl/images/yxl/yxl-NN.jpg → 缩略图 /yxl/images/yxl/yxl-NN_t.webp
 * 未匹配的地址返回 null，调用方回退到原图。
 */
const UPLOAD_RE = /^\/yxl\/uploads\/photo_([0-9a-f]+)\.webp$/i;
const BUILTIN_RE = /^\/yxl\/images\/yxl\/(yxl-\d+)\.(?:jpe?g|png)$/i;

export function photoThumbUrl(url: string): string | null {
  if (!url) return null;
  let m = url.match(UPLOAD_RE);
  if (m) return `/yxl/uploads/photo_${m[1]}_t.webp`;
  m = url.match(BUILTIN_RE);
  if (m) return `/yxl/images/yxl/${m[1]}_t.webp`;
  return null;
}

export function formatAlbumDate(value?: string): string {
  if (!value) return "";
  const s = value.replace("T", " ");
  return s.slice(0, 16);
}
