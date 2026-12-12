import { request, BASE_URL } from "./client";

export interface AlbumItem {
  id: number;
  title: string;
  description: string;
  cover: string;
  photo_count: number;
  sort: number;
  created_at: string;
  updated_at: string;
}

export interface PhotoItem {
  id: number;
  album_id: number;
  url: string;
  caption: string;
  orientation: string;
  sort: number;
  created_at: string;
}

export interface PhotoAdminInfo {
  username: string;
  display_name: string;
}

export interface PhotoAdminSessionInfo {
  id: number;
  device_label: string;
  ip: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  is_current: boolean;
}

export interface PhotoAdminMe {
  authenticated: boolean;
  admin: PhotoAdminInfo | null;
  session: PhotoAdminSessionInfo | null;
}

export function getAlbums() {
  return request<AlbumItem[]>("/api/albums");
}

export function getAlbumById(albumId: number) {
  return request<AlbumItem>(`/api/albums/${albumId}`);
}

export function getAlbumPhotos(albumId: number) {
  return request<PhotoItem[]>(`/api/albums/${albumId}/photos`);
}

export function createAlbum(data: { title: string; description?: string; cover?: string; sort?: number }) {
  return request<AlbumItem>("/api/albums", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateAlbum(
  albumId: number,
  data: { title?: string; description?: string; cover?: string; sort?: number }
) {
  return request<AlbumItem>(`/api/albums/${albumId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function deleteAlbum(albumId: number) {
  return request<{ ok: boolean }>(`/api/albums/${albumId}`, { method: "DELETE" });
}

export function addPhoto(data: {
  album_id: number;
  url: string;
  caption?: string;
  orientation?: string;
  sort?: number;
}) {
  return request<PhotoItem>("/api/albums/photos", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updatePhoto(
  photoId: number,
  data: { caption?: string; orientation?: string; sort?: number }
) {
  return request<PhotoItem>(`/api/albums/photos/${photoId}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function deletePhoto(photoId: number) {
  return request<{ ok: boolean }>(`/api/albums/photos/${photoId}`, { method: "DELETE" });
}

/** 照片墙管理员登录，成功后服务端写入 HttpOnly Cookie */
export function photoAdminLogin(data: { username: string; password: string; remember: boolean }) {
  return request<{ ok: boolean; admin: PhotoAdminInfo; session: PhotoAdminSessionInfo }>(
    "/api/photo-admin/login",
    { method: "POST", body: JSON.stringify(data) }
  );
}

export function photoAdminMe() {
  return request<PhotoAdminMe>("/api/photo-admin/me");
}

export function photoAdminLogout() {
  return request<{ ok: boolean }>("/api/photo-admin/logout", { method: "POST" });
}

export function getPhotoAdminSessions() {
  return request<PhotoAdminSessionInfo[]>("/api/photo-admin/sessions");
}

export function revokePhotoAdminSession(sessionId: number) {
  return request<{ ok: boolean; current: boolean }>(`/api/photo-admin/sessions/${sessionId}`, {
    method: "DELETE",
  });
}

export function logoutAllPhotoAdmin() {
  return request<{ ok: boolean; revoked: number }>("/api/photo-admin/logout-all", { method: "POST" });
}

/** 上传相册照片，成功后返回原图/中图/缩略图地址与方向 */
export async function uploadAlbumPhoto(
  file: File
): Promise<{ url: string; mid?: string; thumb?: string; orientation: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE_URL}/api/upload/album-photo`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    let detail = `照片上传失败 (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = data.detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json();
}
