# 变更记录

本文件记录 YXL 专属站点的迭代过程。版本号按 `主.次.修订` 递增，日期为北京时间。

## [1.2.0] - 2026-12-09

### 新增

- 全站公安联网备案展示：主站页脚固定备案栏、静态保底页备案卡片、管理后台独立备案条，均配警徽图标。
- 工信部备案号更正为 `黔ICP备2026016307号-1`。
- 静态页补充 Open Graph 与 Twitter Card 社交分享元数据。
- 静态页增加禁用 JavaScript 时的 `noscript` 提示。
- 归档迁移期运维脚本至 `migration/scripts/history/`，便于追溯与复用。

### 修复

- 音乐接口 `/yxl/api/music` 与 `/yxl/api/uapis` 被误转发至 FastAPI 导致 404。
- 关于页封面由旧班级合照替换为杨小丽单人照，并解决二次裁切切到面部的问题。
- 管理后台 72 处接口前缀由 `/api/` 更正为 `/yxl/api/`。
- 上传接口返回地址补齐 `/yxl/uploads/` 前缀。
- 后台新建说说默认状态改为 `published`，发布后前台可见。
- 后台独立 CSP，消除 Element Plus 内联样式与 blob worker 被拦截。

### 安全

- 静态站 `X-Frame-Options` 提升为 `DENY`，新增 `Cross-Origin-Opener-Policy`。
- CSP 增加 `form-action` 限制。
- 移除归档脚本中的明文口令，改为 `ADMIN_PASS` 环境变量注入。

## [1.1.0] - 2026-12-08

### 新增

- Dream-Space 全站迁移至 `liguijiang.com/yxl`：Next.js 3001、FastAPI 8000、MySQL、Nginx。
- 静态保底页 `/yxl/wish/` 独立服务，端口 3002。
- Vue 管理后台 `/yxl/admin/`，支持发布动态、上传照片、管理留言。
- 游客留言放开，新增昵称与头像字段。

### 变更

- 旧域名 `dream-space.vip` 301 重定向至 `liguijiang.com/yxl`。
- 旧站目录删除，释放约 3151 MB。

## [1.0.0] - 2026-12-08

### 新增

- 单文件静态站点 `public/index.html`：深色极简科技风、玻璃拟态卡片、星点背景、图片灯箱、隐藏彩蛋。
- 零依赖 Node 留言服务 `server.js`：限流、蜜罐、JSON 持久化、gzip、ETag、安全响应头。
- 静态站留言管理页 `public/admin.html`。
- Docker、systemd、Nginx 部署配置。
