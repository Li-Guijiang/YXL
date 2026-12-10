import { request, qs, BASE_URL } from "./client";
import type { GitHubUser } from "./types";

export interface MessageItem {
  id: number;
  github_user_id: number | null;
  parent_id: number | null;
  content: string;
  status: string;
  likes: number;
  created_at: string;
  github_user: GitHubUser | null;
  nickname?: string;
  avatar?: string;
  is_owner?: boolean;
  images?: string[];
  replies: MessageItem[];
}

export function getMessages(params?: { page?: number; size?: number }) {
  // _t 避免浏览器或中间代理复用旧的空列表响应
  return request<MessageItem[]>(`/api/messages${qs({ ...params, _t: Date.now() })}`, {
    headers: { "X-Device-Token": getDeviceToken() },
  });
}

export function getMessagesCount() {
  return request<{ count: number }>("/api/messages/count");
}

export function createMessage(data: {
  content: string;
  parent_id?: number;
  nickname?: string;
  avatar?: string;
  images?: string[];
}) {
  return request<MessageItem>("/api/messages", {
    method: "POST",
    body: JSON.stringify({ ...data, owner_token: getDeviceToken() }),
    headers: {
      "X-Device-Token": getDeviceToken(),
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    },
  });
}

/** 删除留言：服务端校验设备标识，仅本人设备或管理员可删除 */
export function deleteMessage(msgId: number) {
  const token = getToken();
  return request<{ ok: boolean }>(`/api/messages/${msgId}`, {
    method: "DELETE",
    headers: {
      "X-Device-Token": getDeviceToken(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
}

/** 上传留言头像（公开接口，后端强制裁剪为 256x256 WEBP） */
export async function uploadAvatar(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE_URL}/api/upload/avatar`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(`头像上传失败 (${res.status})`);
  const data = await res.json();
  return data.url as string;
}

/** 上传留言配图（公开接口，后端等比缩放并转为 WEBP，限制 8MB） */
export async function uploadMessageImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE_URL}/api/upload/message-image`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(`图片上传失败 (${res.status})`);
  const data = await res.json();
  return data.url as string;
}

export function likeMessage(msgId: number, unlike = false) {
  return request<MessageItem>(`/api/messages/${msgId}/${unlike ? "unlike" : "like"}`, {
    method: "POST",
  });
}

export function getGithubUser(token: string) {
  return request<{ id: number; login: string; avatar: string; bio: string }>(
    "/api/auth/github/me",
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
}

/** 设备标识：用于判定留言归属，仅保存在本浏览器，不会泄露给他人 */
export function getDeviceToken(): string {
  if (typeof window === "undefined") return "";
  let token = localStorage.getItem("yxl_device_token");
  if (!token) {
    token = typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
    localStorage.setItem("yxl_device_token", token);
  }
  return token;
}

function getToken(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("github_token") || "";
}
