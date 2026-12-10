<div align="center">

<img src=".github/assets/banner.svg" alt="YXL 专属站点" width="100%">

[![Site](https://img.shields.io/badge/site-liguijiang.com/yxl-0ea5e9?style=for-the-badge&logo=google-chrome&logoColor=white)](https://liguijiang.com/yxl)
[![Build](https://img.shields.io/github/actions/workflow/status/Li-Guijiang/YXL/ci.yml?branch=main&style=for-the-badge&logo=github&label=CI)](https://github.com/Li-Guijiang/YXL/actions)
[![Commits](https://img.shields.io/github/commit-activity/t/Li-Guijiang/YXL/main?style=for-the-badge&logo=git&logoColor=white)](https://github.com/Li-Guijiang/YXL/commits/main)
[![License](https://img.shields.io/badge/license-MIT-22c55e?style=for-the-badge)](LICENSE)

<img src=".github/assets/stats.svg" alt="仓库统计" width="100%">

<img src=".github/assets/commit-flow.svg" alt="提交时间线" width="100%">

<img src=".github/assets/orbit.svg" alt="持续迭代轨道" width="100%">

</div>

本仓库属于杨小丽，存放专属站点 [liguijiang.com/yxl](https://liguijiang.com/yxl) 的源码、图片与文字素材。写过无数接口，接收各式各样的请求，处理报错、清理过期缓存是常态。可和她一起备赛、一起调试代码的那些瞬间，我不想让它们被 GC 回收。很多藏在心底的想法没有写进提交日志，就像后台常驻的守护进程，安安静静运行在这里，不打扰、不推送，只等着她主动访问这条专属路由。

<img src=".github/assets/divider.svg" alt="" width="100%">

## 目录

1. [线上结构](#线上结构)
2. [仓库构成](#仓库构成)
3. [快速开始](#快速开始)
4. [接口一览](#接口一览)
5. [主站维护要点](#主站维护要点)
6. [管理后台](#管理后台)
7. [安全](#安全)
8. [备案](#备案)

---

## 线上结构

| 地址 | 内容 | 技术 |
| --- | --- | --- |
| `/yxl` | 主站：文章、说说、留言、小说、收藏夹、项目、友链、照片墙、归档、音乐、学院场景、关于 | Next.js + FastAPI + MySQL，`basePath=/yxl` |
| `/yxl/academy` | 杨小丽的学院场景：3DGS 实景三维漫游、场景图集与数据采集信息 | 嵌入其域 XGrids 实景，6 张场景截图 |
| `/yxl/wish/` | 静态保底页：生日文案、隐藏彩蛋、留言板 | 单文件 HTML + 零依赖 Node 服务 |
| `/yxl/admin/` | 站点管理：登录后可发布动态、上传照片、管理留言与内容 | Vue SPA，由 FastAPI 静态挂载 |

主站由原 `dream-space.vip` 整体迁移改造而来，迁移过程见 [`migration/README.md`](migration/README.md)。静态保底页不依赖数据库与 Python 环境，即使后端维护期间也能独立访问。

## 仓库构成

| 路径 | 说明 |
| --- | --- |
| `public/index.html` | 静态站点主页面，CSS 与 JS 全内联，双击可独立打开 |
| `public/admin.html` | 静态站留言管理页 |
| `public/images/` | 10 张照片与头像，约 1.2 MB |
| `server.js` | 零依赖 Node 服务：静态托管、留言接口、限流、JSON 持久化 |
| `migration/` | 迁移手册、脚本、Nginx 配置、前端补丁、内容 SQL |
| `deploy/` | 静态站与旧域名下线的 Nginx 配置、systemd 单元 |
| `.github/assets/` | README 动态横幅、统计卡片与分隔线 SVG |
| `.github/workflows/ci.yml` | 静态检查：JS、Shell、Python 语法与 JSON 校验 |
| `Dockerfile` | 静态站容器化运行，留言数据挂载持久化 |

## 快速开始

```bash
node server.js                  # 默认 8080
PORT=8099 ADMIN_TOKEN=xxx node server.js
```

1. 页面：`http://127.0.0.1:8080/`；
2. 管理：`http://127.0.0.1:8080/admin`；
3. 健康检查：`/api/health`。

仅查看页面效果时，直接双击 `public/index.html`；此时留言板会提示需通过线上地址访问。

## 接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `api/comments?limit=100&offset=0` | 读取留言，倒序，最多 200 条 |
| `POST` | `api/comments` | 发表留言，请求体 `{ name, content }` |
| `DELETE` | `api/comments/:id` | 删除留言，需 `X-Admin-Token` |
| `GET` | `api/health` | 健康检查 |

防护：单 IP 10 分钟 5 条、每日 30 条，全站每小时 200 条；蜜罐字段、单条链接数限制、8 KB 请求体上限；留言以纯文本渲染，不做 HTML 解析。

## 主站维护要点

1. 启动：`pm2 start yxl-frontend`（3001）、`pm2 start yxl-backend`（8000）、`pm2 start yxl-wish`（3002）；
2. 改文案与内容：优先在 `/yxl/admin/` 后台操作，或直接维护数据库 `post`、`chatter`、`album`、`photo` 表；
3. 换照片：放入 `/www/wwwroot/yxl/Kirameku/public/images/yxl/`，Nginx 已直供该目录，无需重建；
4. 关于页封面：由 Nginx 精确 location 直供 `public/images/9c33b42c990125ea5e9fd540845b1755.png`，替换该文件即可，生成方式见 `migration/scripts/13-refine-about-cover.sh`；
5. 音乐：歌单 ID 位于 `siteConfig.ts` 的 `cloudMusicPlaylistId`；歌词经 `/yxl/api/music?lrc=<id>` 服务端代取，避免 CSP 拦截；
6. 留言：游客可直接在 `/yxl/messages` 提交，无需登录；列表 4 秒轮询同步，仅本设备可删除自己的留言；
7. 学院场景：`/yxl/academy` 嵌入 XGrids 实景漫游，图集位于 `public/images/academy/`；
8. 重新构建：`bash migration/scripts/03-build.sh`，必须先停服务再构建，1.8 GB 机器建议 `NODE_OPTIONS=--max-old-space-size=700`；
9. 增删路由或改动 `public/` 其他目录的文件，必须重新构建才会生效；
10. 后台 `dist/` 重建后，须重跑 `migration/scripts/08`、`11`、`12` 号脚本，否则接口前缀、默认发布状态与 CSP 会回退。

## 管理后台

1. 地址：`https://liguijiang.com/yxl/admin/`，登录页含图形验证码；
2. 登录后可在「说说」发布动态、在「相册」上传照片、在「留言」管理内容；新建说说默认「已发布」，保存后前台刷新即可见；
3. 上传接口返回 `/yxl/uploads/...`，Nginx 同时兼容历史 `/uploads/...` 相对地址；
4. 后台有独立的宽松 CSP，允许 Element Plus 内联样式与 blob worker，见 `migration/nginx/liguijiang.com.yxl.conf`；
5. 端到端验收脚本见 `migration/scripts/09-e2e-api-verify.sh`，执行前设置 `ADMIN_PASS` 环境变量。

## 安全

1. 后台登录口令、宝塔面板口令与 SSH 口令均为迁移期设置，交付后须立即修改；
2. 仓库与脚本不得写入任何口令，凭据一律通过环境变量注入；
3. `public/images/` 与主站图集为个人照片，请勿外传。

## 备案

全站三处（主站 `/yxl`、静态保底页 `/yxl/wish/`、管理后台 `/yxl/admin/`）页脚均固定展示以下备案信息，请勿删除：

1. 工信部备案：`黔ICP备2026016307号-1`，链接 `https://beian.miit.gov.cn/`；
2. 公安联网备案：`贵公网安备520522022522645号`，链接 `https://www.beian.gov.cn/portal/registerSystemInfo?recordcode=520522022522645`，配警徽图标 `public/images/gongan-beian.png`（图标内嵌于静态页，双击本地文件亦可显示）。

备案部署脚本见 `migration/scripts/14-gongan-beian.sh` 与 `15-admin-beian.sh`。

<img src=".github/assets/divider.svg" alt="" width="100%">

<div align="center">

本站持续更新中 · 最后同步 2026-12-10

</div>

## License

MIT
