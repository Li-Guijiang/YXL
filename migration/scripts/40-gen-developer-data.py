#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate src-live/data/developer.ts from the GitHub API snapshot."""
import io
import json
import os
import subprocess

ROOT = r"D:\WorkBuddy\2026-12-08-23-15-49"
repos = json.load(open(ROOT + r"\.tmp\gh_repos.json", encoding="utf-8-sig"))
user = json.load(open(ROOT + r"\.tmp\gh_user.json", encoding="utf-8-sig"))
by_name = {r["name"]: r for r in repos}
stars = sum(r.get("stargazers_count", 0) for r in repos)
langs = sorted({r["language"] for r in repos if r.get("language")})
commit_count = subprocess.run(
    ["git", "rev-list", "--count", "HEAD"],
    cwd=ROOT + r"\.tmp\YXL", capture_output=True, text=True
).stdout.strip()

# 精选项目（手工润色描述）
curated = [
    ("YXL", "为杨小丽长期维护的专属站点：Next.js 16 + FastAPI + MySQL，包含相册式图库与可漫游的三维学院场景。", "TypeScript"),
    ("DreamAI", "通用 AI 助手项目：让每个人都能清晰地思考、自由地创造，并保持对世界的好奇。", "Python"),
    ("CyberLife", "八肢体仿生平台：步态生成、BCI / IMU 融合、全景视觉与 FEC 鲁棒传输。", "Python"),
    ("fire-smoke-detection-yolov8", "基于 YOLOv8 的火焰与烟雾实时检测（Ultralytics + OpenCV + cvzone）。", "Python"),
    ("SmartManufacturing", "智能制造管理平台：智能工厂运营、数字化产线与数据管理。", "Python"),
    ("fanzha-ai", "国家反诈 AI API → OpenAI 兼容格式的反向代理服务（仅学习用途）。", "Python"),
    ("Dream-Space", "持续生长的数字空间项目，用技术记录青春与柔软的想象。", "TypeScript"),
    ("Optimization-and-Performance-Comparison-of-TSP-Using-GA-PSO-and-ACO",
     "用遗传算法、粒子群、蚁群算法求解旅行商问题，并做性能对比研究。", "Python"),
]
projects = []
for name, desc, lang in curated:
    r = by_name.get(name, {})
    projects.append({
        "name": name,
        "desc": desc,
        "lang": lang,
        "stars": r.get("stargazers_count", 0),
        "forks": r.get("forks_count", 0),
        "url": r.get("html_url", "https://github.com/Li-Guijiang/" + name),
    })

data = f'''// 开发者档案 · 数据快照（来源：GitHub API，2026-12-14 更新）
// GitHub: https://github.com/Li-Guijiang
// 资料有变化时改这里即可，页面与公告共用同一份数据。

export interface DevProject {{
  name: string;
  desc: string;
  lang: string;
  stars: number;
  forks: number;
  url: string;
}}

export interface DevSkillGroup {{
  icon: "code" | "server" | "data" | "palette" | "spark";
  title: string;
  items: string[];
}}

export const developer = {{
  name: "李贵江",
  handle: "Li-Guijiang",
  letter: "L",
  role: "全栈开发者 · AI 应用 · 数据与 3D",
  tagline: "把想法做成能跑的东西。",
  avatar: "/yxl/images/developer/avatar.jpg",
  school: "贵州职业技术学院 · 信息工程学院",
  github: "https://github.com/Li-Guijiang",
  qq: "599575094",
  wechat: "BlueArchive46BA",
  joinedGithub: "2025 年 8 月",
  repoCount: {len(repos)},
  totalStars: {stars},
  siteCommits: {commit_count or 141},
  languages: {json.dumps(langs, ensure_ascii=False)},
  intro: [
    "我是李贵江，一名还在路上的全栈开发者。喜欢把一个模糊的念头，一点点变成能被打开、被使用、被记住的东西。",
    "从 Python 自动化、YOLOv8 视觉检测，到 Spring / FastAPI 后端、Next.js 全栈，再到三维重建与 AI 应用，我习惯边做边学，把每次比赛、每个需求都当成一次真实的练习。",
    "这个站点是写给杨小丽的长期纪念空间。写代码、调排版、修缓存、做 3D 场景，都是想让它在很多年以后依然能打开。",
  ],
  now: [
    "在做一款剧情向 RPG 小游戏（代号 PROJECT YXL-01）",
    "为 YXL 站点持续做体验与性能优化",
    "备赛数据加工利用 / 技能大赛",
    "持续维护 DreamAI 等开源项目",
  ],
  skillGroups: [
    {{
      icon: "code",
      title: "前端 & 交互",
      items: ["Next.js 16", "React 19", "TypeScript", "Tailwind CSS 4", "Framer Motion", "响应式与动效设计"],
    }},
    {{
      icon: "server",
      title: "后端 & 运维",
      items: ["Node.js", "Python / FastAPI", "MySQL", "Nginx", "PM2 / 宝塔", "Linux 服务器"],
    }},
    {{
      icon: "data",
      title: "数据 & 算法",
      items: ["Pandas / NumPy", "OpenCV", "YOLOv8", "爬虫与清洗", "GA / PSO / ACO", "SQL"],
    }},
    {{
      icon: "palette",
      title: "3D & 设计",
      items: ["Blender", "3DGS 实景扫描", "Photoshop", "Premiere", "视觉小说 UI", "插画风动效"],
    }},
  ] as DevSkillGroup[],
  projects: {json.dumps(projects, ensure_ascii=False, indent=4)} as DevProject[],
  siteTech: [
    "Next.js 16（App Router）+ React 19 + TypeScript，全站挂在 /yxl 子路径",
    "FastAPI + SQLModel + MySQL 提供留言、相册与后台能力",
    "Nginx 反代 + PM2 守护，在 1.8 GB 小内存服务器上做低内存构建与部署",
    "照片墙支持相册管理、缩略图管线与一年不可变缓存",
    "学院场景使用其域 K2 实景扫描 + 3D 高斯泼溅，iframe 懒加载官方查看器",
    "DeepSeek Harness 参与开发协作：代码评审、调试与部署验证",
  ],
  timeline: [
    {{ date: "2025.08", title: "加入 GitHub", desc: "注册 Li-Guijiang，开始把作品放到公开仓库。" }},
    {{ date: "2026.11", title: "备赛与项目并行", desc: "数据加工利用、技能大赛、智能制造与视觉检测项目持续推进。" }},
    {{ date: "2026.12.08", title: "YXL 站点启动", desc: "为杨小丽开始搭建专属站点，从静态页到全栈迁移。" }},
    {{ date: "2026.12.12", title: "照片墙 2.0", desc: "相册式图库、缩略图管线、性能与缓存重构。" }},
    {{ date: "2026.12.14", title: "开发者页 & 游戏企划", desc: "上线开发者公告与档案，宣布剧情 RPG 小游戏计划。" }},
  ],
}};

export const gameProject = {{
  codename: "PROJECT YXL-01",
  title: "《拾光 · 学院篇》",
  note: "暂定名",
  genre: "剧情向 RPG · 轻解谜",
  status: "企划中",
  platform: "Web 端优先",
  features: ["重走学院 3 楼实景", "收集散落的记忆碎片", "对话选择与多结局", "由真实三维场景驱动"],
  description:
    "这是一款把学院实景与故事结合起来的剧情小游戏：你会陪着杨小丽走过熟悉的走廊，在光斑和地砖之间捡起被遗忘的片段，把一段普通的校园日常，拼成一个只属于她的故事。",
}};
'''

out = ROOT + r"\src-live\data\developer.ts"
io.open(out, "w", encoding="utf-8", newline="\n").write(data)
print("written", out, os.path.getsize(out), "bytes")
print("repos:", len(repos), "stars:", stars, "langs:", langs, "commits:", commit_count)
