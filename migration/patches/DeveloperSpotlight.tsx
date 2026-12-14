"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { developer, gameProject } from "@/data/developer";
import { getNoticeMessageCount } from "@/app/api/notice";

function openAnnouncement() {
  window.dispatchEvent(new CustomEvent("yxl:open-dev-announcement"));
}

/** 首页常驻的开发者企划横幅：让「谁在开发这个网站 / 即将有什么」被看见 */
export default function DeveloperSpotlight() {
  const [noticeCount, setNoticeCount] = useState(0);

  useEffect(() => {
    let alive = true;
    getNoticeMessageCount()
      .then((data) => {
        if (alive) setNoticeCount(data.count || 0);
      })
      .catch(() => {
        /* 接口异常时保持默认文案 */
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-[#EBCFB2]/80 p-3.5 shadow-lg shadow-[#A96B3F]/10 sm:p-4"
      style={{
        background:
          "linear-gradient(115deg, rgba(255,248,238,0.94) 0%, rgba(255,234,214,0.9) 55%, rgba(255,224,203,0.86) 100%)",
      }}
    >
      <div className="vn-grain pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-white/50 blur-3xl" />

      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className="hidden h-14 w-14 shrink-0 sm:flex"
            style={{ animation: "vn-float-slow 4.6s ease-in-out infinite" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={developer.avatarMoe}
              alt="开发者头像"
              className="h-full w-full rounded-full border-2 border-white/80 object-cover shadow-md"
            />
          </span>
          <span className="sm:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={developer.avatarMoe}
              alt="开发者头像"
              className="h-11 w-11 rounded-full border-2 border-white/80 object-cover shadow-md"
            />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-bold tracking-[0.18em] text-[#B06A45]">
              <span className="rounded-full bg-[#FDE4CE] px-2 py-0.5">DEVELOPER&apos;S LETTER</span>
              <span className="rounded-full border border-[#E7C6A8] px-2 py-0.5 text-[9px] tracking-wider">
                开发公告 · 企划中
              </span>
            </div>
            <p className="vn-serif mt-1.5 line-clamp-2 text-[13px] font-bold text-[#54392C] sm:truncate sm:text-[15px]">
              开发者正在筹备一款剧情 RPG 小游戏 · {gameProject.codename}
            </p>
            <p className="mt-0.5 line-clamp-1 text-[10px] text-[#8E6B53] sm:truncate sm:text-[11px]">
              {noticeCount > 0
                ? `已有 ${noticeCount} 条公告留言 · 点击查看公告，或者先认识一下本站作者。`
                : "点击查看开发公告，或者先认识一下本站作者。"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={openAnnouncement}
            className="vn-choice-primary inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold text-white transition-all sm:min-h-[40px] sm:px-4 sm:text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            查看公告
            {noticeCount > 0 && (
              <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[9px] font-bold text-white">
                ♡ {noticeCount}
              </span>
            )}
          </button>
          <Link
            href="/developer"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#E0B995] bg-white/60 px-3.5 text-[11px] font-medium text-[#9A5A3A] transition-colors hover:bg-white/85 sm:min-h-[40px] sm:px-4 sm:text-xs"
          >
            开发者主页
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
