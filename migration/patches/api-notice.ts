import { request } from "./client";

export interface NoticeMessage {
  id: number;
  nickname: string;
  content: string;
  created_at: string;
}

/** 公告留言列表（最新在前） */
export function getNoticeMessages(limit = 50) {
  return request<NoticeMessage[]>(`/api/notice-messages?limit=${limit}`);
}

export function getNoticeMessageCount() {
  return request<{ count: number }>("/api/notice-messages/count");
}

export function createNoticeMessage(data: { nickname?: string; content: string }) {
  return request<NoticeMessage>("/api/notice-messages", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
