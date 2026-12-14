"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Code2,
  Copy,
  Cpu,
  Database,
  ExternalLink,
  Gamepad2,
  GraduationCap,
  Heart,
  MapPin,
  Palette,
  Rocket,
  Server,
  Sparkles,
  Terminal,
} from "lucide-react";
import FadeIn from "@/components/ui/FadeIn";
import DevMascot from "@/components/developer/DevMascot";
import { useToast } from "@/components/providers/ToastProvider";
import { developer, gameProject, type DevSkillGroup } from "@/data/developer";

const GithubIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden>
    <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.379.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.161 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
  </svg>
);

const QQIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden>
    <path d="M12 2c-4.418 0-8 3.582-8 8 0 1.25.289 2.433.805 3.49-1.024 1.708-1.53 3.843-1.021 5.308.203.585.806.84 1.341.57.828-.418 1.625-1.025 2.296-1.722 1.335.539 2.862.854 4.579.854 1.716 0 3.243-.315 4.578-.854.671.697 1.468 1.304 2.296 1.722.535.27 1.138.015 1.341-.57.509-1.465.003-3.6-1.021-5.308C19.71 12.433 20 11.25 20 10c0-4.418-3.582-8-8-8zm-2.5 8c-.828 0-1.5-.895-1.5-2s.672-2 1.5-2 1.5.895 1.5 2-.672 2-1.5 2zm5 0c-.828 0-1.5-.895-1.5-2s.672-2 1.5-2 1.5.895 1.5 2-.672 2-1.5 2z" />
  </svg>
);

const WeChatIcon = ({ className = "" }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden>
    <path d="M8.5 13.5c-3.59 0-6.5-2.42-6.5-5.4 0-2.98 2.91-5.4 6.5-5.4s6.5 2.42 6.5 5.4c0 2.98-2.91 5.4-6.5 5.4zm7.5 7.8c-2.76 0-5-2.02-5-4.5 0-2.48 2.24-4.5 5-4.5s5 2.02 5 4.5c0 2.48-2.24 4.5-5 4.5z" />
  </svg>
);

const SKILL_ICONS: Record<DevSkillGroup["icon"], typeof Sparkles> = {
  code: Code2,
  server: Server,
  data: Database,
  palette: Palette,
  spark: Sparkles,
};

const LANG_COLORS: Record<string, string> = {
  TypeScript: "#3178C6",
  Python: "#3572A5",
  JavaScript: "#F1E05A",
  Vue: "#41B883",
  CSS: "#663399",
  "ASP.NET": "#512BD4",
  "Jupyter Notebook": "#DA5B0B",
};

function SectionTitle({
  icon: Icon,
  eyebrow,
  title,
  desc,
}: {
  icon: typeof Sparkles;
  eyebrow: string;
  title: string;
  desc?: string;
}) {
  return (
    <div className="mb-4 flex items-start gap-3 md:mb-6">
      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F6A877] to-[#E77C5C] text-white shadow-lg shadow-[#E77C5C]/25">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#C0855C]">{eyebrow}</p>
        <h2 className="vn-serif mt-0.5 text-xl font-black text-slate-800 dark:text-white md:text-2xl">{title}</h2>
        {desc && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 md:text-sm">{desc}</p>}
      </div>
    </div>
  );
}

export default function DeveloperPage() {
  const { addToast } = useToast();
  const [copied, setCopied] = useState<string | null>(null);

  const copyValue = useCallback(
    async (value: string, label: string) => {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = value;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopied(label);
      addToast("success", `${label} 已复制：${value}`);
      window.setTimeout(() => setCopied(null), 2000);
    },
    [addToast]
  );

  const openAnnouncement = useCallback(() => {
    window.dispatchEvent(new CustomEvent("yxl:open-dev-announcement"));
  }, []);

  return (
    <div className="relative z-10 mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 md:py-12">
      {/* ===== Hero ===== */}
      <FadeIn>
        <section className="relative overflow-hidden rounded-[26px] border-2 border-[#EFD9C2] bg-[#FFF8EE] p-5 shadow-2xl shadow-[#A96B3F]/10 sm:rounded-[32px] sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#FFE3C6]/80 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#FFD6CE]/60 blur-3xl" />
          <div className="vn-grain pointer-events-none absolute inset-0 opacity-50" />

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
            <div className="relative shrink-0 self-start">
              <div className="rounded-[22px] bg-gradient-to-br from-[#F6A877] via-[#E98A62] to-[#D96F55] p-[3px] shadow-xl">
                <div className="h-24 w-24 overflow-hidden rounded-[19px] border-2 border-white sm:h-32 sm:w-32">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={developer.avatar}
                    alt={`${developer.name} 的头像`}
                    className="h-full w-full object-cover"
                    fetchPriority="high"
                  />
                </div>
              </div>
              <span className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border-2 border-[#FFF8EE] bg-[#34D399] px-2 py-0.5 text-[10px] font-bold text-white shadow">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                开放交流
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-bold tracking-[0.18em] text-[#B06A45] sm:text-[10px]">
                <span className="rounded-full bg-[#FCE6D2] px-2.5 py-1">DEVELOPER PROFILE</span>
                <span className="rounded-full border border-[#E7C6A8] px-2.5 py-1 tracking-wider">本站作者 / 全栈开发</span>
                <span className="rounded-full border border-[#E7C6A8] px-2.5 py-1 tracking-wider">网名 Dream👀</span>
              </div>
              <h1 className="vn-serif mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-3xl font-black tracking-tight text-[#3B2A22] sm:text-4xl">
                {developer.name}
                <span className="text-base font-semibold tracking-wide text-[#C07A4E] sm:text-lg">@{developer.handle}</span>
              </h1>
              <p className="mt-1 text-sm font-semibold text-[#8A5F45] sm:text-base">{developer.role}</p>
              <p className="vn-serif mt-1.5 text-sm text-[#6B5142] sm:text-[15px]">「{developer.tagline}」</p>

              <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] text-[#7A5A44] sm:text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E7C6A8]/80 bg-white/60 px-2.5 py-1">
                  <GraduationCap className="h-3.5 w-3.5" />
                  {developer.school}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E7C6A8]/80 bg-white/60 px-2.5 py-1">
                  <GithubIcon className="h-3.5 w-3.5" />
                  {developer.repoCount} 个开源仓库
                </span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={developer.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#2A2130] px-4 text-xs font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5"
                >
                  <GithubIcon className="h-4 w-4" />
                  GitHub 主页
                  <ExternalLink className="h-3.5 w-3.5 opacity-70" />
                </a>
                <button
                  type="button"
                  onClick={() => void copyValue(developer.qq, "QQ")}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-[#E7C6A8] bg-white/70 px-4 text-xs font-bold text-[#8A5233] transition-colors hover:bg-white"
                >
                  <QQIcon className="h-4 w-4" />
                  QQ {developer.qq}
                  {copied === "QQ" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 opacity-60" />}
                </button>
                <button
                  type="button"
                  onClick={() => void copyValue(developer.wechat, "微信号")}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border-2 border-[#E7C6A8] bg-white/70 px-4 text-xs font-bold text-[#8A5233] transition-colors hover:bg-white"
                >
                  <WeChatIcon className="h-4 w-4" />
                  微信 {developer.wechat}
                  {copied === "微信号" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 opacity-60" />}
                </button>
              </div>
            </div>

            <div className="hidden shrink-0 lg:block" style={{ animation: "vn-float-slow 5.6s ease-in-out infinite" }}>
              <DevMascot className="h-auto w-[150px]" />
            </div>
          </div>

          <div className="relative mt-6 grid grid-cols-3 gap-2 border-t border-[#EED8C2] pt-4">
            {[
              { value: developer.repoCount, label: "开源仓库" },
              { value: developer.totalStars, label: "GitHub 星标" },
              { value: developer.siteCommits, label: "本站提交" },
            ].map((s) => (
              <div key={s.label} className="text-center">
                <p className="vn-serif text-xl font-black text-[#B4623F] sm:text-2xl">{s.value}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#A08A78]">{s.label}</p>
              </div>
            ))}
          </div>
        </section>
      </FadeIn>

      {/* ===== 关于我 ===== */}
      <FadeIn delay={0.05} className="mt-4 md:mt-6">
        <section className="grid gap-4 md:grid-cols-3 md:gap-6">
          <div className="rounded-3xl border border-white/40 bg-white/45 p-5 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-slate-900/45 md:col-span-2 md:p-7">
            <SectionTitle icon={Heart} eyebrow="ABOUT ME" title="关于我" />
            <div className="space-y-3 text-sm leading-7 text-slate-600 dark:text-slate-300 md:text-[15px] md:leading-8">
              {developer.intro.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <div className="mt-5 rounded-2xl border border-[#E7C6A8]/70 bg-[#FFF6EA] p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#A65B3E]">
                <Rocket className="h-3.5 w-3.5" /> 现在在做
              </p>
              <ul className="mt-2 space-y-1.5">
                {developer.now.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-[#6B5142] md:text-[13px]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E9A46B]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 终端卡片 */}
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#221C2A] shadow-2xl">
            <div className="flex items-center gap-1.5 border-b border-white/10 bg-white/5 px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF6058]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28C93F]" />
              <span className="ml-2 flex items-center gap-1 text-[10px] text-white/40">
                <Terminal className="h-3 w-3" /> li-guijiang — zsh
              </span>
            </div>
            <div className="space-y-2.5 p-4 font-mono text-[11px] leading-6 text-[#E9DCCB] md:text-xs">
              <p>
                <span className="text-[#8BE3C3]">$</span> whoami
              </p>
              <p className="text-[#FFB98A]">李贵江 · Li-Guijiang</p>
              <p>
                <span className="text-[#8BE3C3]">$</span> cat contact.json
              </p>
              <pre className="whitespace-pre-wrap text-[#C9B8A6]">{`{
  "github": "Li-Guijiang",
  "qq": "${developer.qq}",
  "wechat": "${developer.wechat}"
}`}</pre>
              <p>
                <span className="text-[#8BE3C3]">$</span> status
              </p>
              <p className="flex items-center gap-1.5 text-[#8BE3C3]">
                正在做一款剧情 RPG 小游戏<span className="animate-pulse">▊</span>
              </p>
              <p className="pt-1 text-[10px] text-white/35"># 更多项目 → github.com/{developer.handle}</p>
            </div>
          </div>
        </section>
      </FadeIn>

      {/* ===== 技术栈 ===== */}
      <FadeIn delay={0.1} className="mt-4 md:mt-6">
        <section>
          <SectionTitle icon={Cpu} eyebrow="TOOLBOX" title="技术栈" desc="常用、正在用、愿意一起折腾的工具。" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {developer.skillGroups.map((group) => {
              const Icon = SKILL_ICONS[group.icon] ?? Sparkles;
              return (
                <div
                  key={group.title}
                  className="group rounded-2xl border border-white/40 bg-white/40 p-4 shadow-lg backdrop-blur-md transition-transform duration-300 hover:-translate-y-1 dark:border-white/10 dark:bg-slate-900/40"
                >
                  <p className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-100">
                    <Icon className="h-4 w-4 text-[#E08A63]" />
                    {group.title}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {group.items.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-slate-200/70 bg-white/60 px-2 py-0.5 text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </FadeIn>

      {/* ===== 游戏企划 ===== */}
      <FadeIn delay={0.15} className="mt-4 md:mt-6">
        <section
          id="game"
          className="relative overflow-hidden rounded-[26px] border-2 border-[#3B3045] bg-[#2A2133] p-5 text-[#F7E9DA] shadow-2xl sm:rounded-[30px] sm:p-7"
        >
          <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-[#FFC98A]/15 blur-3xl" />
          <div
            className="pointer-events-none absolute right-8 top-6 h-16 w-16 rounded-full sm:h-20 sm:w-20"
            style={{
              background: "radial-gradient(circle at 35% 32%, #FFF8E4, #FFDCA6 60%, #FFC078)",
              boxShadow: "0 0 60px 18px rgba(255,210,150,0.25)",
            }}
          />
          <div className="relative flex flex-col gap-4 md:flex-row md:items-start">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[9px] font-bold tracking-[0.18em] sm:text-[10px]">
                <span className="rounded-full bg-[#FFD9AE]/15 px-2.5 py-1 text-[#FFD9AE]">
                  {gameProject.codename}
                </span>
                <span className="rounded-full border border-[#FFD9AE]/25 px-2.5 py-1 text-[#FFD9AE]/85">
                  {gameProject.status} · {gameProject.genre}
                </span>
              </div>
              <h2 className="vn-serif mt-2 text-2xl font-black sm:text-3xl">
                {gameProject.title}
                <span className="ml-2 text-xs font-normal tracking-wider text-[#FFD9AE]/60">{gameProject.note}</span>
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-[#D9C8BC]">{gameProject.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {gameProject.features.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-[#F0DCCB] sm:text-[11px]"
                  >
                    <Gamepad2 className="h-3 w-3 text-[#FFD9AE]" />
                    {f}
                  </span>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={openAnnouncement}
                  className="vn-choice-primary inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-xs font-bold text-white transition-transform hover:-translate-y-0.5"
                >
                  <Sparkles className="h-4 w-4" />
                  再看一次开发公告
                </button>
                <span className="text-[10px] text-[#C9B1A0]/70">
                  原型开发中 · 有进展会先出现在站点公告里
                </span>
              </div>
            </div>
            <div className="hidden shrink-0 md:block" style={{ animation: "vn-float-slow 5.2s ease-in-out infinite" }}>
              <DevMascot className="h-auto w-[170px]" />
            </div>
          </div>
        </section>
      </FadeIn>

      {/* ===== 开源项目 ===== */}
      <FadeIn delay={0.2} className="mt-4 md:mt-6">
        <section>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <SectionTitle
              icon={Rocket}
              eyebrow="OPEN SOURCE"
              title="开源项目"
              desc="GitHub 上的一部分作品，欢迎 star、issue、一起改进。"
            />
            <a
              href={developer.github}
              target="_blank"
              rel="noopener noreferrer"
              className="mb-4 inline-flex items-center gap-1 rounded-full border border-slate-300/60 bg-white/50 px-3 py-1.5 text-[11px] text-slate-600 transition-colors hover:text-[#B4623F] dark:border-white/10 dark:bg-white/5 dark:text-slate-300 md:mb-6"
            >
              查看全部 {developer.repoCount} 个仓库
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4">
            {developer.projects.map((p) => (
              <a
                key={p.name}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col rounded-2xl border border-white/40 bg-white/40 p-4 shadow-lg backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:border-[#E7C6A8] dark:border-white/10 dark:bg-slate-900/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-mono text-[13px] font-bold text-slate-700 dark:text-slate-100">
                    {p.name}
                  </p>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-colors group-hover:text-[#D07A52] dark:text-slate-600" />
                </div>
                <p className="mt-1.5 line-clamp-2 flex-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400 md:text-xs">
                  {p.desc}
                </p>
                <div className="mt-2.5 flex items-center gap-3 text-[10px] text-slate-400 dark:text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: LANG_COLORS[p.lang] || "#94A3B8" }}
                    />
                    {p.lang}
                  </span>
                  <span>★ {p.stars}</span>
                  <span className="ml-auto opacity-0 transition-opacity group-hover:opacity-100">查看仓库 →</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      </FadeIn>

      {/* ===== 本站故事 ===== */}
      <FadeIn delay={0.25} className="mt-4 md:mt-6">
        <section>
          <SectionTitle
            icon={Code2}
            eyebrow="BEHIND THIS SITE"
            title="这个站点是怎么造出来的"
            desc="从一封静态页到一个能长期维护的专属空间。"
          />
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-3xl border border-white/40 bg-white/40 p-5 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-slate-900/40 md:col-span-2 md:p-6">
              <ul className="space-y-2.5">
                {developer.siteTech.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[13px] leading-6 text-slate-600 dark:text-slate-300">
                    <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[#4FBFA8]" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-4 rounded-2xl bg-[#FFF6EA] px-4 py-3 text-[11px] leading-6 text-[#8A6A52] md:text-xs">
                从 12 月 8 日开始搭建，经历了整站迁移、留言与大图上传、照片墙 2.0、学院 3D 场景和缓存自愈等迭代。
                这个站点会一直保持更新——像一段长期运行的服务，安静、稳定，随时可以被打开。
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
              {[
                { k: "Next.js 16", v: "App Router" },
                { k: "FastAPI", v: "Python 后端" },
                { k: "MySQL", v: "数据存储" },
                { k: "Nginx + PM2", v: "1.8 GB 服务器" },
              ].map((item) => (
                <div
                  key={item.k}
                  className="rounded-2xl border border-white/40 bg-white/40 p-3 text-center shadow-lg backdrop-blur-md dark:border-white/10 dark:bg-slate-900/40"
                >
                  <p className="font-mono text-xs font-bold text-slate-700 dark:text-slate-100 md:text-sm">{item.k}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">{item.v}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </FadeIn>

      {/* ===== 时间线 ===== */}
      <FadeIn delay={0.3} className="mt-4 md:mt-6">
        <section>
          <SectionTitle icon={Calendar} eyebrow="TIMELINE" title="一点时间线" />
          <div className="rounded-3xl border border-white/40 bg-white/40 p-5 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-slate-900/40 md:p-6">
            <ol className="relative space-y-4 border-l-2 border-[#EAD3BC] pl-5">
              {developer.timeline.map((t) => (
                <li key={t.date} className="relative">
                  <span className="absolute -left-[26px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-[#E08A63] shadow dark:border-slate-900" />
                  <p className="font-mono text-[10px] font-bold tracking-wider text-[#C0855C]">{t.date}</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-700 dark:text-slate-100">{t.title}</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400 md:text-xs">{t.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </FadeIn>

      {/* ===== 联系 ===== */}
      <FadeIn delay={0.35} className="mt-4 md:mt-6">
        <section>
          <SectionTitle
            icon={MapPin}
            eyebrow="CONTACT"
            title="联系我"
            desc="建站、合作、技术交流，或者只是想聊聊——都欢迎。"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <a
              href={developer.github}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-2xl border border-white/40 bg-white/45 p-4 shadow-lg backdrop-blur-md transition-transform hover:-translate-y-1 dark:border-white/10 dark:bg-slate-900/40"
            >
              <GithubIcon className="h-5 w-5 text-slate-700 dark:text-slate-200" />
              <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-100">GitHub</p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-[#B4623F]">github.com/{developer.handle}</p>
              <p className="mt-2 text-[10px] text-slate-400">代码、项目与开源协作</p>
            </a>
            <button
              type="button"
              onClick={() => void copyValue(developer.qq, "QQ")}
              className="rounded-2xl border border-white/40 bg-white/45 p-4 text-left shadow-lg backdrop-blur-md transition-transform hover:-translate-y-1 dark:border-white/10 dark:bg-slate-900/40"
            >
              <QQIcon className="h-5 w-5 text-[#2B7BE4]" />
              <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-100">QQ</p>
              <p className="mt-0.5 font-mono text-[11px] text-[#B4623F]">{developer.qq}</p>
              <p className="mt-2 flex items-center gap-1 text-[10px] text-slate-400">
                点击复制 {copied === "QQ" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              </p>
            </button>
            <button
              type="button"
              onClick={() => void copyValue(developer.wechat, "微信号")}
              className="rounded-2xl border border-white/40 bg-white/45 p-4 text-left shadow-lg backdrop-blur-md transition-transform hover:-translate-y-1 dark:border-white/10 dark:bg-slate-900/40"
            >
              <WeChatIcon className="h-5 w-5 text-[#07C160]" />
              <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-100">微信</p>
              <p className="mt-0.5 font-mono text-[11px] text-[#B4623F]">{developer.wechat}</p>
              <p className="mt-2 flex items-center gap-1 text-[10px] text-slate-400">
                点击复制 {copied === "微信号" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              </p>
            </button>
          </div>
        </section>
      </FadeIn>

      {/* ===== 底部 ===== */}
      <FadeIn delay={0.4} className="mt-6 md:mt-10">
        <div className="flex flex-col items-center justify-between gap-3 rounded-3xl border border-white/40 bg-white/35 p-4 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/35 sm:flex-row">
          <p className="text-center text-[11px] leading-5 text-slate-500 dark:text-slate-400 sm:text-left">
            本站由 <span className="font-bold text-[#B4623F]">{developer.nickname}</span> 设计与开发 · DeepSeek Harness 协作完成
            <br className="hidden sm:block" />
            如果你也想做一个属于自己的长期站点，欢迎来找我聊聊。
          </p>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-300/60 bg-white/60 px-4 text-xs text-slate-600 transition-colors hover:text-[#B4623F] dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              回到首页
            </Link>
            <button
              type="button"
              onClick={openAnnouncement}
              className="vn-choice-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white"
            >
              开发者公告
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </FadeIn>
    </div>
  );
}
