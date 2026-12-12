import { siteConfig } from "@/siteConfig";

const BASE_URL = siteConfig.apiBaseUrl;

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const method = (options?.method || "GET").toUpperCase();
  let url = `${BASE_URL}${path}`;
  if (method === "GET") {
    // 追加时间戳：旧 Service Worker / 中间缓存即使残留也无法命中旧响应
    url += (url.includes("?") ? "&" : "?") + "_t=" + Date.now().toString(36);
  }
  const res = await fetch(url, {
    ...options,
    // 相册/留言等内容随时变化，禁用浏览器缓存，避免看到旧数据
    cache: options?.cache ?? "no-store",
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    let detail = `API Error: ${res.status}`;
    try {
      const data = await res.json();
      if (data?.detail && typeof data.detail === "string") detail = data.detail;
    } catch {
      /* ignore non-JSON error body */
    }
    throw new ApiError(detail, res.status);
  }
  return res.json();
}

function qs(params?: Record<string, string | number | undefined>): string {
  if (!params) return "";
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== ""
  );
  if (!entries.length) return "";
  return "?" + new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
}

export { request, qs, ApiError, BASE_URL };
