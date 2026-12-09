# 变更记录

本文件记录 YXL 专属站点的迭代过程。版本号按 `主.次.修订` 递增，日期为北京时间。

## [1.2.2] - 2026-12-09

### 修复

- 留言页发送按钮原先要求 GitHub 登录，未登录时按钮禁用；但 Ctrl+Enter 直接调用提交函数，造成「只能按快捷键发送」的现象。现移除登录限制，游客填写昵称即可点击发送。
- 移动端发送按钮触控高度提升至 44px，提示文案按屏幕宽度切换为「输入后点击发送」。

### 新增

- 留言列表每 4 秒轮询同步，页面隐藏时暂停、回到前台立即拉取；仅数据变化时更新，避免整页重渲染。站内任一设备发布留言后，其他已打开页面约 5 秒内可见。

## [1.2.1] - 2026-12-09

### 修复

- 天气组件移除 `nominatim.openstreetmap.org` 反向地理编码。该域名在国内网络连接超时，首次进入组件需等待数十秒且最终仍退回 IP 定位。改为本地城市坐标表最近邻匹配，定位耗时从数十秒降至毫秒级。
- 搜索组件站点图标由 `google.com/s2/favicons` 改用 `favicon.im`，此前图标因域名不可达全部加载失败。
- Python 演练场运行时由 `cdn.jsdelivr.net` 切换至 `registry.npmmirror.com`，此前脚本加载失败导致页面不可用。

### 新增

- `components/widgets/toolbox/cnCities.ts`：内置 104 个主要城市坐标，提供 Haversine 最近邻解析，最近城市超过 150 公里时放弃判定。

### 变更

- Nginx CSP 移除 `nominatim.openstreetmap.org`，放行 `registry.npmmirror.com`，白名单与代码实际依赖保持一致。
- 天气组件定位超时由 8 秒收紧至 6 秒，并关闭高精度定位以降低移动端耗电。
- 音乐卡片旁短句改由本地文案池提供。原 `uapis.cn/api/v1/saying` 为随机内容，出现过「绝望是虚假的，但希望亦是如此」等消极句子，与站点定位不符；同时减少一处外部依赖。
- 首页头像补充 `fetchPriority="high"` 与 `decoding="async"`，改善首屏最大内容绘制。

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
