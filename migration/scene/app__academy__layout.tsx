import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "学院场景 · YXL 专属站点",
  description:
    "杨小丽的学院场景：K2 信息学院 3 楼三维实景漫游，704 万个高斯点重建的整层校园实景。",
};

export default function AcademyLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
