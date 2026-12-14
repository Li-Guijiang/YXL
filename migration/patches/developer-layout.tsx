import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dream👀 · 开发者 | YXL 专属站点",
  description:
    "认识 YXL 专属站点的开发者 Dream👀（李贵江）：全栈开发者、AI 应用与 3D 场景实践者，GitHub Li-Guijiang，正在筹备剧情 RPG 小游戏。",
};

export default function DeveloperLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
