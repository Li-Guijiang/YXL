"use client";

import Link from "next/link";
import { siteConfig } from "@/siteConfig";
import { developer } from "@/data/developer";

/**
 * 全站页脚备案栏：工信部备案 + 公安联网备案，固定显示在每一页底部。
 * 采用高对比底色与警徽图标，满足备案信息清晰可辨的要求。
 */
export default function BeianBar() {
  const icp = siteConfig.icpConfig;
  const ga = siteConfig.gonganConfig;

  return (
    <footer className="relative z-30 w-full border-t border-slate-200/70 dark:border-slate-700/60 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 py-3 flex flex-col sm:flex-row items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
        {icp?.name && (
          <a
            href={icp.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          >
            <span className="font-semibold tracking-wide">{icp.name}</span>
          </a>
        )}
        {ga?.name && (
          <a
            href={ga.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          >
            {ga.badgeImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={ga.badgeImage}
                alt="公安联网备案"
                className="w-5 h-5 object-contain"
              />
            )}
            <span className="font-semibold tracking-wide">{ga.name}</span>
          </a>
        )}
        <span className="hidden sm:inline text-slate-400 dark:text-slate-500">|</span>
        <span className="text-slate-500 dark:text-slate-400">© 2026 YXL · 本站内容仅作私人纪念</span>
        <span className="hidden sm:inline text-slate-400 dark:text-slate-500">|</span>
        <Link
          href="/developer"
          className="inline-flex items-center gap-1 text-slate-500 transition-colors hover:text-[#B4623F] dark:text-slate-400 dark:hover:text-[#F0A97A]"
          title="认识本站开发者"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/yxl/images/developer/avatar-moe.jpg"
            alt=""
            className="h-4 w-4 rounded-full object-cover"
          />
          设计开发 · {developer.nickname}
        </Link>
      </div>
    </footer>
  );
}
