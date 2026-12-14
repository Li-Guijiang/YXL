# 迁移执行手册 · Dream-Space → liguijiang.com/yxl

本手册记录把原 `dream-space.vip` 全站迁移到 `https://liguijiang.com/yxl` 的实际实施过程，包含架构取舍、执行步骤、验收标准与回滚方式。所有脚本均可重复执行（幂等或带归档），不含任何服务器口令。

---

## 一、迁移结论

原站不是静态站点，而是全栈应用：Next.js 16（App Router，Turbopack）+ FastAPI + MySQL 5.7 + 阿里云 OSS（可选）+ 独立阅读服务（Kotlin，8085，未运行）。因此「复制文件」不可行，采用**子路径重建**方案：

| 项目 | 迁移前 | 迁移后 |
| --- | --- | --- |
| 站点入口 | `dream-space.vip`（80/443 → 3000） | `liguijiang.com/yxl`（443 → 3001） |
| 前端实例 | 3000，无 basePath | 3001，`basePath=/yxl`、`assetPrefix=/yxl` |
| 后端 | 8000，`/api/`、`/uploads/`、`/admin/` | 同一实例，前缀改为 `/yxl/api/` 等 |
| 数据库 | `Dream-Space`（MySQL） | 同一库，内容替换为杨小丽版本 |
| 静态资源 | `public/` 239 MB（含视频背景） | 同步迁移，图片另由 Nginx 直供 |
| 旧域名 | 独立 vhost | 301 到 `https://liguijiang.com/yxl$request_uri` |
| 旧目录 | `/www/wwwroot/dream`（3152 MB） | 已删除，释放 3151 MB |

---

## 二、目录与进程

| 路径 | 说明 |
| --- | --- |
| `/www/wwwroot/yxl/Kirameku` | 前端（Next.js），`node_modules` 沿用原目录复制 |
| `/www/wwwroot/yxl/Kirameku-backend` | 后端（FastAPI），`.env` 保留原数据库与 OSS 配置 |
| `/www/wwwroot/yxl/venv` | Python 3.13 虚拟环境，已改写内部绝对路径 |
| `/www/wwwroot/yxl/wish` | 静态保底站点（本仓库 `public/`），含彩蛋与留言板 |
| `/www/backup/yxl-migrate/<时间戳>` | 迁移前备份：数据库 dump、前端源码、后端、Nginx 与 pm2 配置、SHA256 |

PM2 进程：

| 进程 | 命令 | 端口 |
| --- | --- | --- |
| `yxl-frontend` | `next start -p 3001` | 3001（仅本机） |
| `yxl-backend` | `uvicorn app.main:app --port 8000` | 8000 |
| `yxl-wish` | `node server.js`（`BASE_PATH=/yxl/wish`） | 3002（仅本机） |

---

## 三、执行步骤

### 1. 备份（必须首先执行）

```bash
bash migration/scripts/01-backup.sh
```

产出：`db-Dream-Space.sql.gz`、`kirameku-src.tar.gz`、`backend.tar.gz`、`runtime-config.tar.gz`、`SHA256SUMS`。

### 2. 迁移前端并打补丁

```bash
bash migration/scripts/02-migrate-frontend.sh
```

作用：复制源码 → 写入 `next.config.ts` 与 `siteConfig.ts`（见 `patches/`）→ 修正硬编码根路径 → 替换品牌字面量 → 清理旧构建产物。

### 3. 修正 `<Link>` 与裸接口调用

```bash
bash migration/scripts/05-fix-paths.sh
```

两个必须注意的点：

1. `next/link` 的 `href` 由框架自动补 `basePath`，手写 `/yxl/` 会造成 `/yxl/yxl` 的 404；
2. 组件里直接 `fetch("/api/...")` 会落到主站 8010 接口，必须改成 `/yxl/api/...`；统一客户端 `app/api/client.ts` 已通过 `apiBaseUrl: "/yxl"` 处理，无需改动。

### 4. 构建（串行，勿与恢复服务并行）

```bash
bash migration/scripts/03-build.sh
```

服务器内存仅 1.8 GB，`next build` 峰值约 1.5 GB。脚本会先停 MySQL、后端与前端，构建完成并校验 `.next/BUILD_ID` 后再恢复服务；`NODE_OPTIONS=--max-old-space-size=1400`。若先恢复服务再构建，构建会被 OOM killer 打断（`SIGKILL`），线上直接 502。

### 5. 内容替换

```bash
mysql ... < migration/sql/content-yxl.sql
```

写入内容：站点标题与描述、ICP 备案号、3 篇文章、6 条碎片、1 个相册 9 张照片；清空旧文章、旧说说、旧友链与收藏。照片存于 `public/images/yxl/`，库内路径带 `/yxl` 前缀。

### 6. Nginx 接入

把 `migration/nginx/liguijiang.com.yxl.conf` 的 `location` 段并入 `liguijiang.com` 的 443 `server { }`，`nginx -t && nginx -s reload`。旧域名使用 `migration/nginx/dream-space.vip.retire.conf` 做 301。

### 7. 清理旧站

```bash
bash migration/scripts/04-cleanup.sh
```

脚本内置闸门：先校验 `/yxl` 全路由为 200 且品牌无残留，任一失败即中止。通过后依次删除旧前端进程、移出旧 vhost、重载 Nginx、删除 `/www/wwwroot/dream`、`pm2 save`，并输出释放的空间。

### 8. 静态保底页独立服务

`/yxl/wish/` 使用本仓库的零依赖 Node 服务，目录结构为 `wish/{server.js,package.json,public/,data/}`：

```bash
cd /www/wwwroot/yxl/wish
PORT=3002 BASE_PATH=/yxl/wish DATA_DIR=/www/wwwroot/yxl/wish/data \
  pm2 start server.js --name yxl-wish --cwd /www/wwwroot/yxl/wish
```

它的留言独立存放于 `wish/data/comments.json`，与主站 MySQL 互不影响；Nginx 中该路径为反向代理而非 `alias`。注意 `--interpreter none` 只适用于带 shebang 的脚本，Node 脚本必须使用默认解释器。

---

## 四、验收标准

1. 全部路由 200：`/yxl`、`/yxl/posts`、`/yxl/moments`、`/yxl/photowall`、`/yxl/about`、`/yxl/messages`、`/yxl/timeline`、`/yxl/projects`、`/yxl/bookmark`、`/yxl/friends`、`/yxl/music`、`/yxl/feed`、`/yxl/wish/`；
2. 文章详情页 200（`/yxl/posts/yxl-route` 等）；
3. 资源无 404：以无头浏览器监听网络，单页 90～160 个请求全部正常；
4. 品牌无残留：首页 HTML 中不出现「梦境」「IT联邦」「李贵江」；
5. 数据一致：文章 3、碎片 6、照片 9；
6. 旧域名 301 正确：`dream-space.vip/posts/abc` → `liguijiang.com/yxl/posts/abc`。

---

## 五、回滚

1. 恢复配置：`/www/backup/yxl-migrate/<时间戳>/runtime-config.tar.gz` 含原 `dream-space.vip.conf`、`liguijiang.com.conf`、`pm2 dump`；
2. 恢复数据：`gunzip < db-Dream-Space.sql.gz | mysql -u<user> -p <Dream-Space>`；
3. 恢复代码：`kirameku-src.tar.gz` + `backend.tar.gz` 解包到 `/www/wwwroot/dream/Dream-Space`，`pm2 start dream-frontend dream-backend`。

注意：旧目录删除后，回滚依赖上述备份包，不再有原目录副本。

---

## 六、已知限制

1. **管理后台可用，但构建产物不在本仓库**：`/yxl/admin/` 由 FastAPI 挂载 `Kirameku-backend/admin/dist`，该产物以本地 Node 22 构建后上传。重建后台后必须重新执行第七节的 08、11、12 号脚本，否则接口前缀、默认发布状态与 CSP 会回退。
2. **小说模块**：`/novel` 依赖独立阅读服务（默认 8085），迁移前即未运行，页面可打开但列表为空。
3. **图片追加需重建或直供**：Next 构建期会快照 `public/` 目录，构建后新增的图片由 Nginx `location /yxl/images/yxl/` 直接提供；其他目录新增文件仍需重新构建。关于页封面使用精确 `location` 直供，见 7.2。
4. **构建内存**：1.8 GB 机器必须串行构建，且构建期间页面不可用（约 40 秒）。
5. **备案**：全站已展示 `黔ICP备2026016307号-1` 与公安联网备案 `贵公网安备520522022522645号`（详见第八节）。
6. **实时性范围**：后台发布动态、上传照片、留言后，前台刷新即可见；留言提交后前端立即追加显示。当前没有 WebSocket 或 SSE 推送，不做跨客户端主动推送。

---

## 七、收尾修复（第二轮：功能可用性）

第二轮逐项修复音乐、封面、管理后台、上传与发布链路。脚本位于 `migration/scripts/06-13-*.sh`，按编号顺序执行；涉及登录的脚本须先设置 `ADMIN_PASS` 环境变量，脚本内不含任何凭据。所有脚本执行前均自动备份被修改的配置文件或构建产物。

### 7.1 音乐接口 404

| 项 | 内容 |
| --- | --- |
| 现象 | `/yxl/music` 显示「暂无音乐，请在 siteConfig 中配置 cloudMusicIds」 |
| 原因 | `app/api/music/route.ts`、`app/api/music/stream/route.ts`、`app/api/uapis/route.ts` 属 Next App Router 自有路由；通用 `location /yxl/api/` 剥离前缀后转发到 FastAPI 8000，后端无此路由 |
| 定位 | `curl http://127.0.0.1:3001/yxl/api/music?id=17943739323` 返回 200、5197 字节真实歌单，证明 Next 侧正常 |
| 修复 | `06-fix-music-routes.sh`：在通用 `/yxl/api/` 之前插入 `location /yxl/api/music` 与 `location /yxl/api/uapis`，`proxy_pass http://127.0.0.1:3001` 不带 URI 以保留 `/yxl` 前缀 |
| 结果 | 对外 `/yxl/api/music` 返回 200；音乐页显示「如果呢 / 郑润泽」及播放列表 |

Nginx 前缀 location 按最长匹配生效，`/yxl/api/music` 长于 `/yxl/api/`，因此优先命中；`/yxl/api/music/stream` 亦被同一前缀覆盖。

### 7.2 关于页封面

| 项 | 内容 |
| --- | --- |
| 现象 | 顶部横幅为旧班级多人合照 |
| 原因 | `app/about/page.tsx` 硬编码 `/yxl/images/9c33b42c990125ea5e9fd540845b1755.png`，`about.md` 无 frontmatter 覆盖 |
| 约束 | 不重建前端（1.8 GB 机器串行构建会中断线上约 40 秒） |
| 修复 | `07-fix-about-cover.sh` 生成真实 PNG 覆盖原文件，并用 `location = /yxl/images/9c33...png` 精确直供，绕开 Next 的 `public/` 构建期快照 |
| 精修 | 首版窄带裁切被页面 `object-cover` 二次裁切，只剩额头与眼睛；`13-refine-about-cover.sh` 改为「中央清晰头肩特写 + 两侧柔化背景」的 1400×400 构图，脸部恒定居中 |
| 结果 | `HTTP 200`、`image/png`、1400×400；桌面与移动端均显示完整面部 |

### 7.3 管理后台接口前缀

| 项 | 内容 |
| --- | --- |
| 现象 | 后台页面 200，但登录与所有操作请求发往 `/api/...`，落到主站 8010 并返回 404 |
| 原因 | 本地构建的 Vue SPA 把接口硬编码为 `/api/xxx`；其 axios 封装未设置 `baseURL`，因此无法用配置覆盖 |
| 修复 | `08-fix-admin-api-prefix.sh`：遍历 `dist/static/js/*.js`，把 `` `/api/ `` 与 `"/api/` 替换为 `` `/yxl/api/ `` 与 `"/yxl/api/` |
| 结果 | 14 个文件共 72 处替换，残留清零；后台登录接口返回 `code:0` 与 JWT |

### 7.4 上传图片 URL

| 项 | 内容 |
| --- | --- |
| 现象 | `POST /yxl/api/upload/image` 返回 `/uploads/<file>`，前台 `<img>` 落到主站路径 |
| 修复 | `10-fix-upload-and-chatters.sh`：`app/api/upload.py` 本地分支改为 `/yxl/uploads/<file>`（OSS 分支不变）；Nginx 增加根 `location /uploads/` 兜底，兼容历史相对地址 |
| 结果 | 上传返回 `/yxl/uploads/...`；`/yxl/uploads/` 与 `/uploads/` 两条路径均返回 200 |

### 7.5 后台默认发布状态

| 项 | 内容 |
| --- | --- |
| 现象 | 后台「新增说说」默认 `status=draft`，而前台 `/yxl/moments` 只拉取 `published`，发布后前台看不到 |
| 修复 | `11-fix-chatter-default-status.sh`：把构建产物中表单默认值 `status:`draft`` 改为 `status:`published``（3 处，筛选下拉的 draft 选项保持不变） |
| 结果 | 以 `published` 发布后立即出现在前台 `GET /yxl/api/chatters` 结果中 |

### 7.6 后台 CSP 与品牌

| 项 | 内容 |
| --- | --- |
| 现象 | `/yxl/admin/` 未定义自己的 `add_header`，继承 server 级严格 CSP，Element Plus 内联样式、blob worker 与图标请求被拦截；后台标题仍为 Kirameku |
| 修复 | `12-fix-admin-csp-brand.sh`：为该 location 定义完整安全头（含 `style-src 'unsafe-inline'`、`worker-src blob:`、`connect-src https:`）；`platform-config.json` 的 `Title` 改为 `YXL 站点管理` |
| 结果 | 浏览器控制台异常清零；标题为「登录 \| YXL 站点管理」，页脚版权同步 |

注意：Nginx 中子级一旦定义 `add_header` 便不再继承父级，因此该 location 必须列全 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、`Strict-Transport-Security`。

### 7.7 端到端验收

`09-e2e-api-verify.sh` 与 `10-fix-upload-and-chatters.sh` 覆盖以下链路，测试数据在脚本末尾统一清理：

1. 管理员登录：`POST /yxl/api/auth/login` 返回 `code:0`、JWT、`avatar=/yxl/images/avatar-yxl.jpg`；
2. 后台读取：`auth/me`、`dashboard/stats`、`chatters`、`messages`、`albums`、`posts`、`site-config`、`routes` 共 8 个接口全部 200；
3. 游客留言：无 token 的 `POST /yxl/api/messages` 成功，`GET` 立即可见，`status=approved`；
4. 发布动态：`POST /yxl/api/chatters` 成功，`DELETE /yxl/api/chatters/{id}` 清理；
5. 上传照片：`POST /yxl/api/upload/image` 返回带 `/yxl` 前缀的地址，两条路径均可访问；
6. 最终数据：留言 0 条、动态 6 条、照片 9 张，与内容 SQL 一致。

后端 OpenAPI 共 72 条路由，覆盖文章、说说、相册、留言、评论、站点配置、上传与访客统计。

### 7.8 全路由网络扫描

以无头浏览器逐页监听网络响应，14 个路由合计 908 个请求：

| 结果 | 数量 |
| --- | --- |
| 全部正常的路由 | 13 个 |
| 仅 `ERR_ABORTED` 的路由 | 1 个（`/yxl/moments`，6 次） |
| HTTP 4xx / 5xx | 0 个 |

`/yxl/moments` 的 `ERR_ABORTED` 为懒加载请求在页面滚动与跳转时被浏览器主动取消，不是 404，也不影响资源呈现。

### 7.9 浏览器验收工具

| 脚本 | 用途 |
| --- | --- |
| `migration/scripts/shot.py` | 最小 DevTools Protocol 客户端，另两个脚本依赖其中的 `WS` 类 |
| `migration/scripts/admin_diag.py` | 捕获控制台异常、日志与网络失败，输出最终 DOM 状态 |
| `migration/scripts/admin_login.py` | 无头浏览器填表登录后台，输出实际发出的接口地址并截图；需 `ADMIN_PASS` |

三个脚本须放在同一目录执行，依赖 Python 标准库与本机的 Chrome 或 Edge。

登录页含图形验证码，属正常登录流程；自动化脚本无法识别验证码，因此登录接口、后台页面渲染与 CSP 采用分别验证的方式确认。

### 7.10 安全事项

1. 后台初始登录口令、宝塔面板口令与 SSH 口令均为迁移期设置，交付后须由站点维护者立即修改；
2. 仓库与脚本中不得写入任何口令，`ADMIN_PASS` 等凭据一律通过环境变量注入；
3. 管理员账号 `admin` 的展示名为「杨小丽」，头像指向 `/yxl/images/avatar-yxl.jpg`。

---

## 八、公安联网备案与工信部备案号更新

依据站点合规截图，工信部备案号由 `-2` 更正为 `-1`，并新增公安联网备案。目标是让备案信息在三处页面均清晰可辨：

| 备案 | 内容 | 官方链接 |
| --- | --- | --- |
| 工信部 | `黔ICP备2026016307号-1` | `https://beian.miit.gov.cn/` |
| 公安联网 | `贵公网安备520522022522645号` | `https://www.beian.gov.cn/portal/registerSystemInfo?recordcode=520522022522645` |

### 8.1 实施范围

1. **主站 `/yxl`**：`siteConfig.ts` 更新 `icpConfig.name` 为 `-1`，`gonganConfig` 填入备案号、链接与图标路径；新建 `components/layout/BeianBar.tsx` 并在 `app/layout.tsx` 挂载，固定在所有页面底部；串行重建前端。脚本 `14-gongan-beian.sh`。
2. **静态保底页 `/yxl/wish/`**：`public/index.html` 新增 `.beian-bar` 备案卡片，图标以 base64 内嵌，保证双击本地文件也能显示；工信部号改为 `-1`。改后同步到服务器 `wish/public/`。
3. **管理后台 `/yxl/admin/`**：`index.html` 注入独立备案栏（含警徽图标），登录页与后台首页均可见；脚本 `15-admin-beian.sh`。

### 8.2 图标直供

公安备案警徽 `gongan-beian.png` 需在三处路径可访问。因 Next 构建期快照 `public/`，新增图片不走 Next 静态服务，改由 Nginx 精确 `location` 直供：

- `location = /yxl/gongan-beian.png` → `Kirameku/public/images/gongan-beian.png`
- `location = /yxl/admin/gongan-beian.png` → `admin/dist/gongan-beian.png`
- `/yxl/wish/images/gongan-beian.png` 由 wish 服务自身提供

### 8.3 验收

1. 主站、静态页、后台 HTML 均命中两个备案号；警徽图标路径返回 200；
2. 桌面与移动端截图确认备案栏清晰、无重叠、无错位；
3. 前端重建后 `/yxl`、`/yxl/music`、`/yxl/messages`、`/yxl/about`、`/yxl/admin/` 均 200。

---

## 九、外部依赖可达性治理

### 9.1 背景

站点部分组件依赖境外服务。经国内网络实测，以下三项不可达，直接导致功能异常：

| 依赖 | 用途 | 实测结果 | 影响 |
| --- | --- | --- | --- |
| `nominatim.openstreetmap.org` | 天气组件反向地理编码 | 连接超时（本地与服务器均为 `000`） | 首次进入天气组件等待数十秒，最终仍退回 IP 定位 |
| `www.google.com/s2/favicons` | 搜索组件站点图标 | 连接失败 | 图标被 `onError` 全部隐藏 |
| `cdn.jsdelivr.net` | Pyodide 运行时 | 连接失败 | Python 演练场不可用 |

同时确认以下依赖可正常访问，保持原样：`v1.hitokoto.cn`、`v2.xxapi.cn`、`uapis.cn`、`api.qrserver.com`、`api.injahow.cn`、`unpkg.com`、`registry.npmmirror.com`。

### 9.2 处置

1. **反向地理编码本地化**：新增 `components/widgets/toolbox/cnCities.ts`，内置 104 个主要城市坐标，`resolveCity()` 采用 Haversine 最近邻匹配。最近城市超过 150 公里或坐标落在境外时返回 `null`，调用方不传 `city` 参数，由天气接口按 IP 兜底，避免显示错误城市。
2. **站点图标**：改用 `favicon.im`，实测返回 `image/svg+xml`。
3. **Python 运行时**：改用 `registry.npmmirror.com/pyodide/0.27.0/files/`，含 `pyodide.js`、`pyodide.asm.wasm`、`pyodide-lock.json` 全部资源。
4. **CSP 同步**：移除 `nominatim.openstreetmap.org`，`connect-src` 与 `script-src` 放行 `registry.npmmirror.com`，避免白名单与实际依赖脱节。

脚本：`migration/scripts/18-fix-cdn-deps.sh`、`migration/scripts/18-csp-drop-nominatim.py`。

### 9.3 构建注意事项

服务器内存 1870 MB，`next build` 在 `Collecting page data` 阶段易被 OOM 终止（退出码 137）。可行做法：

1. 依次停止 `yxl-frontend`、`yxl-backend`、`yxl-wish` 与 MySQL，释放约 600 MB；
2. 构建前 `sync; echo 3 > /proc/sys/vm/drop_caches`；
3. `NODE_OPTIONS=--max-old-space-size=1150`，堆上限高于物理余量会触发 OOM Killer；
4. 构建前 `cp -a .next .next.bak-<时分秒>`，构建失败时 `rm -rf .next && cp -a 备份 .next` 即可恢复服务；
5. 构建需数分钟，SSH 长连接可能被中断，建议 `setsid nohup ... > /tmp/build.log` 后台执行后轮询日志。

### 9.4 静态保底页留言数据清理

`yxl-wish` 服务在内存中持有留言列表，并在进程退出时把内存数据写回 `wish/data/comments.json`。因此直接编辑 JSON 文件会在下一次重启时被覆盖。正确顺序：

1. `pm2 stop yxl-wish`，等待 2 秒让进程完成写入；
2. 再把 `data/comments.json` 的 `items` 置为空数组；
3. 最后 `pm2 start yxl-wish`，通过 `GET /yxl/wish/api/comments` 确认 `total: 0`。

主站留言存放在 MySQL 表 `message`，不受此限制。

---

## 十、留言发送与实时同步

### 10.1 发送按钮问题

`app/messages/page.tsx` 中发送按钮原为 `disabled={!user || !inputValue.trim() || submitting}`。`user` 来自 GitHub 登录，未登录时为 `null`，按钮因此始终禁用；而 textarea 的 Ctrl+Enter 直接调用 `handleSubmit()`，绕过了按钮的禁用判断，形成「只能按快捷键发送」的现象。

修复：

1. 移除 `!user` 条件，游客填写昵称后即可点击发送；
2. 移动端按钮增加 `min-h-[44px]` 与更大点击区，提示文案在窄屏显示「输入后点击发送」；
3. Ctrl+Enter 保留，作为桌面端快捷方式。

### 10.2 实时同步方案

采用 4 秒轮询而非 SSE，原因：站点位于 Nginx 反向代理之后，SSE 需额外设置 `proxy_buffering off`、`X-Accel-Buffering: no` 与超时参数；轮询对当前规模更稳健，且不影响后台登录与 CSP 配置。

实现要点：

1. `getMessages({ page: 1, size: 50 })` 每 4 秒请求一次；
2. 页面 `visibilityState !== "visible"` 时暂停，回到前台立即同步一次；
3. 使用 `inFlight` 标志避免请求重叠；
4. 以「留言 ID + 点赞数 + 回复 ID」生成签名，仅在签名变化时调用 `setMessages`，避免整页重渲染打断用户输入。

实测：两个独立浏览器实例同时打开留言页，其中一个点击发送，另一个在 5 秒内自动显示新留言，无需刷新。

端到端测试脚本：`migration/scripts/20-test-message-realtime.py`。

---

## 十一、留言头像与设备级删除权限

### 11.1 数据表变更

`message` 表新增 `owner_token VARCHAR(64) NOT NULL DEFAULT ''` 及索引 `ix_message_owner_token`。MySQL 5.7 不支持 `ADD COLUMN IF NOT EXISTS`，部署时需先查 `information_schema.COLUMNS` 再执行 `ALTER TABLE`。

### 11.2 设备归属

1. 前端在浏览器 `localStorage.yxl_device_token` 中保存 UUID，留言创建时随 `owner_token` 提交。
2. 列表接口读取请求头 `X-Device-Token`，服务层为每条留言计算 `is_owner`；该标识不对外暴露他人的值。
3. 删除接口要求 `X-Device-Token` 与管理员 Bearer Token 至少其一。无管理员身份时，服务端比对 `msg.owner_token`，不匹配返回 403。
4. 前端仅在 `is_owner === true` 时渲染删除按钮，且删除前二次确认。

### 11.3 头像

1. 12 款预设头像由前端生成内联 SVG，不依赖外部服务，也不产生静态文件。
2. 自定义头像走公开接口 `POST /api/upload/avatar`，服务端校验类型与 2 MB 上限，居中裁剪至 256×256 后保存为 WEBP，返回 `/yxl/uploads/avatar_<hex>.webp`。
3. 选择的头像同时写入 `localStorage.yxl_avatar`，下次留言自动沿用。
4. 留言列表的头像渲染改用原生 `img`，以支持 data URI 与任意上传路径。

### 11.4 持久化

留言始终写入 MySQL `message` 表，`status` 默认 `approved`，无过期清理逻辑。前端轮询只读取，不会删除服务端数据；任何访客后续访问都能看到历史留言。

### 11.5 构建补充

1. `build2.sh` 系列脚本不含 `.next` 备份步骤，只有最初的 `build.sh` 有；每次构建前应确认备份存在，否则 OOM 后无法回滚。
2. 低内存服务器上 `--max-old-space-size=1150` 仍有概率触发 OOM（退出码 137），实测 `900` 可稳定完成构建。
3. 构建脚本末端的 `pm2 restart` 偶尔不生效，构建后须单独确认三个服务状态并手动重启。


---

## 十二、学院场景页（K2 信息学院 3 楼三维实景）

### 12.1 需求

用户在 WorkBuddy 中提出：把其域实景（XGRIDS）公开分享页
`https://lcc-viewer.xgrids.cloud/pub/fe96be35-1fa9-4d08-8706-10352367ef19`
里的场景「复制搬运」到 `https://liguijiang.com/yxl`，单独做一个标签页，命名为「杨小丽的学院场景」。

### 12.2 数据勘察

1. 分享页为 Vue SPA；三维清单接口为
   `GET https://api-gw.xgrids.cloud/front-api/lcc-model/user_pub/url?urlKey=<key>`，返回 `.lcc2` 清单地址。
2. `.lcc2` 为 JSON：`splatType=.sog`、`totalSplats=7,035,735`、`totalLevels=4`，一级八叉树瓦片 31 个，`modeSize≈219 MB`。
3. `info/report.json`：设备 K2、扫描 599 s、建模 10:30:11、点云 3,771,260；`info/poses.json`：5,987 帧 SLAM 位姿（10 Hz，行走 214 m）。
4. 分享页未设置 `X-Frame-Options` / CSP `frame-ancestors`，可被跨域 iframe 嵌入。

### 12.3 实现方案

1. 页面：`app/academy/page.tsx`（客户端组件）、`app/academy/layout.tsx`（metadata）、`app/academy/mapData.ts`（轨迹与瓦片投影数据）。
2. 三维本体：iframe 懒加载嵌入原分享页，保持官方交互与 4 级 LOD 流式加载；首屏为本地封面截图 + 「进入实景漫游」按钮，约 219 MB 资源首次点击才开始加载。
3. 页面另含：全屏按钮、新窗口兜底、6 张场景截图 lightbox、SLAM 轨迹 SVG（5,987 帧投影）、场景数据档案与来源说明。
4. 截图：headless Chrome + CDP 驱动分享页（隐藏 UI、强制高质量、第一人称行走），Pillow 裁切压缩为 1400px JPEG，共约 360 KB。
5. 导航：`components/layout/Navbar.tsx` 与 `components/ui/RadialMenu.tsx` 增加 `/academy`（学院，`Box` 图标）；13 项导航在 1024–1279 px 隐藏图标、低于 1024 px 收进汉堡菜单，避免挤压换行。
6. 静态资源：`public/images/academy/`（cover + 5 张截图）。

### 12.4 Nginx 变更

1. `/yxl` 与 `/yxl/` 的 CSP 增加 `frame-src https://lcc-viewer.xgrids.cloud`，否则 iframe 会被默认 `default-src 'self'` 拦截。
2. 新增 `location /yxl/images/academy/` 直供截图，`Cache-Control: public, max-age=604800`。
3. 完整参考配置见 `migration/nginx/liguijiang.com.yxl.conf`。

### 12.5 构建与验收

1. 低内存（1.8 GB）构建经验：`--max-old-space-size=460~560` 可稳定完成；构建前停 MySQL/pm2/nginx 并 `drop_caches`。700 MB 仍会随机 OOM（退出码 137），故配套脚本带 `.next` 备份、两次降级重试与失败自动回滚，见 `migration/scripts/25-build-with-fallback.sh`。
2. 构建产物 BUILD_ID：`G11ifO8dQhfKikTQ7iA_I`（2026-12-09 23:15，heap 460）。
3. 站点 21 个 URL 全部 200（含 `/yxl/academy`、`/yxl/images/academy/*`、`/yxl/api/music`、`/yxl/wish/`）。
4. iframe 实测：点击「进入实景漫游」后分享页在卡片内加载并渲染三维场景（进度条可见），无 CSP 拦截。
5. 桌面 1440/1280/1024 与移动端 430 px 整页截图：无横向溢出，导航单行不换行。
6. 歌词复核：歌单 9 首歌的 `/yxl/api/music?lrc=<id>` 全部 200 且返回 LRC（9/9），音乐页首屏即显示歌词。

### 12.6 复现文件

- `migration/scene/`：页面源码、导航补丁、mapData、截图与生成脚本。
- `migration/scripts/25-build-with-fallback.sh`：带备份/重试/回滚的构建脚本。
- `migration/scripts/26-cdp-netcap.py`：CDP 页面抓包与截图工具。
- `migration/scripts/27-final-check.sh`：全路由与响应头验收脚本。

## 13. 留言图片与粘贴发送（2026-12-10）

### 13.1 功能范围

1. 留言输入框支持点击图片按钮选择文件，也支持在输入框内直接 `Ctrl+V` / `Cmd+V` 粘贴剪贴板截图。
2. 单次最多 8 张，上传后先显示缩略图预览，可逐张移除；文字与图片允许二选一，均非空时一起发送。
3. 留言流中展示缩略图，点击可打开大图层；回复同样支持图片。

### 13.2 后端变更

1. `message` 表新增 `images VARCHAR(2000) NOT NULL DEFAULT ''`，以 JSON 字符串保存图片地址列表。MySQL 版本不允许 `TEXT` 列带默认值，故采用 `VARCHAR(2000)`。
2. `MessageCreate` / `MessageOut` 增加 `images: list[str]`；`message_service` 对地址做白名单校验，仅接受 `/yxl/uploads/...` 与 `https://...`，最多 6 张。
3. 新增公开接口 `POST /api/upload/message-image`：限制 8 MB，接受 JPG/PNG/WEBP/GIF，剥离 EXIF，等比缩放至最长边 1600 px，统一输出 WEBP，返回 `/yxl/uploads/msg_<uuid>.webp`。
4. 既有设备归属与删除权限不变；图片留言仍只能由本设备或管理员删除。

### 13.3 数据库迁移

1. 在后端目录执行 `python3 /tmp/migrate_message_images.py`（对应仓库 `migration/scripts/28-message-images.py`）。
2. 脚本从 `.env` 的 `DATABASE_URL` 读取连接信息，通过 `MYSQL_PWD` 传递口令，先检查列是否存在，再执行 `ALTER TABLE`。
3. 迁移完成后需重启 `yxl-backend`。

### 13.4 部署与验收

1. 前端仍采用本地构建后压缩上传的方式：本地 `npm run build`，将 `.next` 打成约 11 MB 的 tarball，SFTP 上传后在服务器解压，重启 `yxl-frontend`。
2. 本地构建需临时移除 `Noto_Serif_SC` 的 Google 字体请求（国内网络不可达），构建后立即恢复源码；线上衬线文字回退为系统字体。
3. 通过 DevTools 协议真实派发 `ClipboardEvent` 与 `input[type=file]` 的 `change` 事件，两条路径均完成上传、预览、发送与图片展示；测试数据与测试图片已清理。
4. 关键文件：`migration/patches/api-messages.ts`、`migration/patches/messages-page.tsx`、`migration/patches/app__api__upload.py`、`migration/patches/app__models__message.py`、`migration/patches/app__schemas__comment.py`、`migration/patches/app__services__message_service.py`。

## 14. 照片墙管理员与相册管理（2026-12-12）

### 14.1 权限模型

1. 访客：可浏览相册、展开相册、查看大图；不显示任何编辑入口。
2. 照片墙管理员：固定账号 `杨小丽`，仅能管理相册与照片，不进入其他后台模块。
3. 管理员登录入口由「添加照片」按钮触发；未登录时先弹出登录框，登录成功后继续原来的添加入口。
4. 相册写接口同时兼容照片墙 Cookie 会话与原有 Bearer 管理员令牌，避免影响既有 Vue 管理后台。

### 14.2 口令与会话

1. 口令只以 bcrypt 哈希写入服务器 `.env` 的 `PHOTO_ADMIN_PASSWORD_HASH`，代码与数据库均不保存明文。
2. 相关环境变量：`PHOTO_ADMIN_USERNAME`、`PHOTO_ADMIN_PASSWORD_HASH`、`PHOTO_ADMIN_SESSION_DAYS=30`、`PHOTO_ADMIN_SESSION_HOURS=12`。
3. 登录成功后写入 `yxl_photo_admin` Cookie：`HttpOnly`、`Secure`、`SameSite=Lax`、`Path=/`。勾选“记住这台设备”有效 30 天，否则 12 小时。
4. 数据库只保存令牌的 SHA-256 摘要；新增表 `photo_admin_session`，记录设备标识、IP、User-Agent、登录时间、最近活跃时间、过期时间与撤销时间。
5. 登录失败按 IP 限流：10 分钟内最多 5 次失败，超出返回 429。

### 14.3 设备管理

1. `GET /api/photo-admin/sessions` 返回当前账号所有有效会话，并标记当前设备。
2. `DELETE /api/photo-admin/sessions/{id}` 撤销指定设备；撤销当前设备时同时清除 Cookie。
3. `POST /api/photo-admin/logout-all` 撤销全部设备并清除当前 Cookie。
4. 登录框会记住上次使用的账号名（仅账号，不保存密码）；页面提供「退出」按钮。

### 14.4 相册与照片接口

1. 相册：`POST /api/albums` 新建、`PUT /api/albums/{id}` 改名/说明/封面、`DELETE /api/albums/{id}` 删除相册及其照片。
2. 照片：`POST /api/albums/photos` 添加、`PUT /api/albums/photos/{id}` 修改说明与排序、`DELETE /api/albums/photos/{id}` 删除。
3. 上传：`POST /api/upload/album-photo`，仅照片墙 Cookie 会话可调用；限制 12 MB，等比缩放至最长边 2400 px，统一输出 WEBP，返回图片地址与方向。
4. 新照片默认排在相册末尾；相册无封面时自动使用第一张照片，删除封面照片后自动回退到下一张。
5. Nginx 站点 server 块须设置 `client_max_body_size 16m;`，否则大图会在进入后端前被拒绝。

### 14.5 前端交互

1. 照片墙按相册网格展示，卡片支持堆叠封面、展开查看与灯箱。
2. 管理员登录后显示「新建相册 / 登录设备 / 退出」工具栏；相册展开后显示「添加照片 / 管理照片 / 编辑相册」。
3. 添加照片支持点击选择、拖拽文件与批量上传，上传前可逐张填写说明。
4. 管理照片支持拖动手柄排序、修改说明（失焦自动保存）、设为封面与删除。
5. 删除相册前有二次确认，并提示会连同照片一并删除。

### 14.6 迁移与部署

1. 运行 `migration/scripts/29-photo-admin.py`：写入口令哈希并创建 `photo_admin_session` 表。
2. 脚本默认读取 `/tmp/photo_admin_secret` 或环境变量 `PHOTO_ADMIN_PASSWORD`，执行后会删除临时口令文件。
3. 部署顺序：上传后端文件 → 重启 `yxl-backend` → 本地构建前端并上传 `.next` → 重启 `yxl-frontend` → 重载 Nginx。
4. 本次 BUILD_ID：`Ja4TPWyBYgGF3ZHF4Qm3c`。

### 14.7 验收结果

1. 未登录调用相册写接口返回 401；游客页面不显示编辑工具栏。
2. 正确口令登录返回 200，Cookie 属性为 `HttpOnly; Secure; SameSite=lax; Max-Age=2592000`；错误口令返回 401。
3. 新建相册、改名、添加照片、修改说明、排序、设为封面、删除照片、删除相册均返回预期状态码。
4. `删除相册` 首次验收发现先删相册后删照片会触发外键错误，已在 `delete_album` 中增加 `session.flush()` 并复测通过。
5. 撤销当前设备后 `/api/photo-admin/me` 立即返回 `authenticated:false`；退出后再次点击「添加照片」会重新弹出登录框。
6. 桌面 1280 px 与移动端 430 px 截图检查：工具栏不溢出，登录弹窗、上传弹窗、设备列表在小屏可正常滚动。

### 14.8 上传后不显示与相册内新建（1.8.1）

1. 现象：照片实际已上传成功，数据库与 `/yxl/uploads/` 均有文件，但页面看不到新照片。
2. 原因一：新照片默认排在相册末尾，原相册已有 9 张，上传后需要滚动到最底部才能看到。
3. 原因二：`PhotoCard` 依赖 `next/image` 的 `onLoad` 设置 `loaded`，图片命中浏览器缓存时 `onLoad` 可能早于 React 绑定而不触发，图片一直保持 `opacity-0`，只剩骨架屏。
4. 修复一：`add_photo` 新照片改用 `min(sort) - 1`，上传后排在相册最前；手动排序后统一为 `1..n`。
5. 修复二：`PhotoCard` 增加 `ref` 与 `useEffect`，挂载时检查 `img.complete && naturalWidth > 0`，并补充 `onError`，缓存命中也能正常显示。
6. 交互补充：上传弹窗内增加「+ 新建相册」，可直接输入名称创建并自动选中，无需退出弹窗再回页面操作。
7. 构建说明：本机 Turbopack 在清理旧 `.next` 时长时间无输出，改用 `NEXT_DIST_DIR=.next2 npx next build --webpack`，构建完成后将 `.next2` 整体替换为 `.next`；打包时排除 `.next/cache`，产物约 4 MB。
8. 本次 BUILD_ID：`miigjpXQDWesRR3VBhPfN`；已上传的两张照片调整到相册最前，验收时可见。

### 14.9 多相册不显示与上传选错相册（1.8.2）

1. 现象：新建「杨小丽」相册并上传后，页面仍只显示「她的日常」，看起来像相册与照片都没保存。
2. 数据核实：`album` 表已有 id 6、7 两个同名相册，`photo` 表已有对应照片，文件也能正常访问；属于前端展示问题。
3. 原因一：页面在某个相册展开时把其他相册全部隐藏，新建相册恰好被隐藏。
4. 原因二：上传完成后页面使用的是打开弹窗时的旧相册 ID，展开的是「她的日常」，进一步掩盖了新相册。
5. 原因三：在弹窗内新建相册后，父级刷新可能触发弹窗初始化，把已选相册重置为旧值，导致照片写入旧相册。
6. 修复：移除“展开即隐藏其他相册”的逻辑；上传完成回调改为返回实际上传的相册 ID 并自动展开、滚动定位；弹窗内用 `albumIdRef` 记录当前选择，提交时以该引用为准，父级刷新不再重置；新建相册后立即通知父级刷新。
7. 数据整理：两个同名「杨小丽」相册已合并为一个，保留两张照片；相册 3「她的日常」保留 11 张。
8. 同名保护：新建与改名时检查同名相册，重复返回 409；空名称返回 400。
9. 测试记录：访客写入 401；同名 409；空名 400；非法图片地址 400；非法类型 400；13 MB 文件返回 400（Nginx 16m 放行，后端 12 MB 限制生效）；临时相册创建、加图、计数、封面、删除级联全部通过。
10. 界面测试：使用已登录 Cookie 打开照片墙，弹窗内新建相册后上传，页面自动出现新相册卡片并展开，封面与网格图片 `naturalWidth > 0`；新建后直接关闭弹窗，页面也能立即看到新相册；测试相册与测试照片均已清理。
11. 本次 BUILD_ID：`Ap4MyZ3kquZJywb8XGLyX`。

### 14.10 浏览器旧页面缓存（1.8.3）

1. 现象：服务器接口已返回两个相册、12 张与 2 张照片，但用户浏览器仍显示「她的日常 9 张、2026-12-09」。
2. 原因：Next.js 静态页面响应头为 `Cache-Control: s-maxage=31536000`，浏览器复用了旧 HTML 与旧 JS chunk；Nginx 虽设置 `proxy_no_cache`，但只影响 Nginx 自身缓存，不会阻止浏览器缓存上游响应。
3. 修复：在 `location /yxl/` 中 `proxy_hide_header Cache-Control` 并统一下发 `no-store, no-cache, must-revalidate, max-age=0`；新增 `location /yxl/_next/static/` 单独设置 `public, max-age=31536000, immutable`，只让带 hash 的静态资源长缓存。
4. 前端补充：照片墙增加「刷新」按钮，并在页面可见时每 30 秒同步一次相册列表，避免多标签页或后台标签页长期停留在旧状态。
5. 验证：`curl` 检查 `/yxl/photowall` 响应头为 no-store，`/yxl/_next/static/...` 为 immutable；全新浏览器配置打开页面显示「她的日常 12 张」「杨小丽 2 张」。
6. 用户最新上传的照片 id 79 已落在「她的日常」首位，文件可正常访问（HTTP 200，image/webp，83 KB）。
7. 本次 BUILD_ID：`bL_0RfvG6kyAcWyrsETh6`。

### 14.11 展开相册后照片空白（1.8.4）

1. 现象：相册封面能显示，展开后的照片网格为灰色空块；等待后仍不出现。
2. 原因：`PhotoCard` 位于 `AnimatePresence` 的高度展开动画容器内，图片使用 `loading="lazy"`（或 Next Image 的懒加载），在容器初始高度为 0 时被判定为不可见，动画结束后浏览器不再重新触发加载。
3. 修复：照片卡片改为直接 `<img src={photo.url}>`，设置 `loading="eager"` 与 `decoding="async"`，不再经过 Next 图片优化器，也不依赖懒加载观察器；封面仍使用 Next Image。
4. 验证：全新浏览器配置打开 `/yxl/photowall?v=20261212m`，展开「她的日常」后 12 张照片立即显示，包含最新上传的照片 id 79；无灰块、无强制刷新。
5. 本次 BUILD_ID：`f__YYpqldXurJ3cmMKHBY`。


---

## 十三、照片墙 2.0：相册式图库的性能与体验重构

### 13.1 背景与根因

用户反馈「新建相册 / 上传后页面看不到、明明啥都没有」。排查后是多因叠加，不是单点 bug：

1. **旧页面缓存**：Next 静态页面曾下发长缓存，Nginx 已改为 HTML `no-store`、静态 chunk 一年 immutable；
   另新增 `CacheHealer`（chunk 加载失败自动刷新一次、bfcache 恢复广播 `yxl:resume`）兜底。
2. **loading 竞态**：打开相册时 `loadPhotos` 早于 React 状态提交，`isOpen()` 判断失败 → loading 不置位，
   慢网时先闪「这个相册还没有照片」。改用 `openedIdRef/openedSummaryRef` 同步记录，查看器内再以
   `photoCount` 兜底显示骨架屏。
3. **全尺寸原图直出 + N+1 请求**：首屏一次性请求所有相册的所有原图（单张 80-180KB），且相册列表后逐相册拉照片。
4. **错误态被当成空态**：接口失败时列表置空并显示「暂无相册」，与「真的没有相册」无法区分。

### 13.2 后端：多尺寸图片管线

`POST /api/upload/album-photo` 一次生成三档 WEBP：原图（最长边 2400）、中图（1600）、缩略图（560，q74），
响应返回 `url/mid/thumb/orientation`；原图≤1600 时不重复生成中图。批量脚本 `29-gen-photo-thumbs.py`
为历史上传与内置图集补齐缩略图（内置 `yxl-NN.jpg` → `yxl-NN_t.webp`，520px q70），并清理历史 JPG 缩略图。

### 13.3 前端重构

1. 相册列表只发 1 个 `/api/albums` 请求；照片点开相册时按需加载并缓存，不再首屏全量。
2. 相册查看器改为全屏浮层（手机为底部抽屉式全屏），不再用「跨列展开」把其他相册挤到屏幕外。
3. 网格全部使用缩略图 + 骨架屏 + 淡入；`onLoad` 与 `img.complete` 双保险，缓存命中也不会一直透明。
4. 悬停相册卡预取照片接口并预热前 12 张缩略图；空闲时预热第一个相册（尊重 `saveData` 省流量模式）。
5. 灯箱用原图，切换时预加载前后两张；ESC 只关闭灯箱，不会连带关闭相册。
6. 上传：弹窗内新建相册自动选中；两并发上传；成功后用接口返回数据**乐观插入**并自动打开目标相册，
   实测上传完成 0.8s 内就能看到照片；部分失败也会先展示已成功部分。
7. 轮询：45 秒 / 回前台轻量拉列表，用 `updated_at+photo_count+cover` 签名比对，无变化不触发重渲染。
8. 管理弹窗、相册封面、首页照片墙预览统一走缩略图；全站 favicon 由 228KB 压到 64KB。

### 13.4 Nginx 缓存

`/yxl/uploads/`、`/uploads/` 增加 `proxy_hide_header Cache-Control` + `Cache-Control: public, max-age=31536000, immutable`
（文件名含随机 UUID，内容不覆盖）；`/yxl/images/yxl/` 保持 7 天；页面 HTML 保持 `no-store`。

### 13.5 验收

1. `31-photo-e2e.py`：**34/34 PASS** —— 访客浏览、封面缩略图、打开相册 12 张全部加载、灯箱、ESC 行为、
   管理员登录、弹窗内新建相册、上传、上传后即时可见、刷新持久化、匿名访客可见、移动端无横向溢出。
2. 相册打开到 12 张缩略图全部加载：重构前 8.3s → 重构后 4.5s（无缓存首开，桌面 headless 实测），
   二次打开命中 immutable 缓存接近 0 延迟。
3. 线上 BUILD_ID `_dg6JwZ8_fzAMJwgI5Dlv`；相册数据恢复为「她的日常 12 张」「杨小丽 2 张」，
   孤儿图片文件已清理（uploads 仅保留 17 个被引用文件），测试数据全部清除。

### 13.6 复现文件

- `migration/patches/`：`app__photowall__page.tsx`、`components__photos__*.tsx`、
  `app__api__albums.ts`、`app__api__client.ts`、`app__api__upload.py`、`app__layout.tsx`、`components__layout__CacheHealer.tsx`
- `migration/scripts/`：`29-gen-photo-thumbs.py`、`30-deploy-frontend.sh`、`31-photo-e2e.py`、
  `32-build-frontend.ps1`、`33-cleanup-orphan-files.py`
- `migration/nginx/liguijiang.com.yxl.conf`


---

## 十四、反复看到旧数据的真凶：主站 Service Worker（scope=/）

### 14.1 现象

照片墙 2.0 上线后，用户仍反复看到「她的日常 9 张」等两天前的数据；服务器 API 与全新浏览器均为最新。
访问日志中出现两个决定性线索：

1. 用户浏览器持续请求 `/sw.js`（304）；
2. 用户浏览器请求 `/yxl/_next/yxl/_next/static/chunks/*`（双前缀、404）等旧构建资源。

主站 `Dream AI offline shell` 的 Service Worker（`/sw.js`，注册于主站 `assets/js/app.js`，scope=`/`）在
`fetch` 里只豁免了 `/api/`，却把 `/yxl/api/albums` 等子站接口当普通 GET 资源 **cache-first + cache.put**。
用户几天前访问时把旧的 `/yxl/api/albums` 响应写进了 SW 缓存，之后所有照片墙页面都拿到旧 JSON：
界面是新版、数据是旧的；新建/上传写库成功，但列表读取仍命中旧缓存，于是表现为「怎么都没有」。

### 14.2 修复（三层）

1. **SW 自毁脚本**：`/www/wwwroot/liguijiang.com/web/sw.js` 替换为 kill-switch 版本——
   `install` 时 `skipWaiting`；`activate` 时清空所有 Cache Storage → `clients.claim` → 给所有窗口
   带上 `_cache_reset` 参数重新导航 → `self.registration.unregister()`；`fetch` 不再拦截任何请求。
   Nginx 对 `location = /sw.js` 下发 `Cache-Control: no-cache, no-store` 与 `Clear-Site-Data: "cache"`。
2. **主站停止注册**：主站 `assets/js/app.js` 中的 `navigator.serviceWorker.register("/sw.js")` 改为 no-op，
   避免再次注册污染 `/yxl`。
3. **前端双重保险**：
   - `CacheHealer` 每次加载主动 `getRegistrations().unregister()` 并清空 Cache Storage；
   - `app/api/client.ts` 所有 GET 接口追加 `_t=<时间戳>`，即使 SW/代理残留旧缓存也无法命中；
   - 页面 HTML 继续 `no-store`，静态 chunk 与 uploads 继续 immutable。

### 14.3 验证（复现→修复）

`36-verify-sw-killswitch.py` 完整模拟用户环境：临时装回旧 SW → 注册并缓存 `/yxl/api/albums`（复现问题）→
服务器换回 kill-switch → 刷新页面。结果：旧 SW 注销、Cache Storage 清空、页面自动带参数刷新，
API 已返回最新相册（连用户刚建的 333 都在），页面渲染最新列表。

另以全新浏览器验证：`/sw.js` 为 kill-switch（无 `dreamai-shell` 字样）、响应头
`cache-control: no-cache, no-store` + `clear-site-data: "cache"`；照片墙 API 请求均带 `_t=`；
`navigator.serviceWorker.getRegistrations().length === 0`、`caches.keys().length === 0`。

### 14.4 用户侧操作

有了这一版，用户只需 **普通刷新一次（F5）**：导航请求 network-first 拿到新 HTML，新前端会自己注销 SW、
清缓存并用 `_t` 请求最新数据；如果个别浏览器仍保留旧页面，`Ctrl+Shift+R` 一次即可。


---

## 十五、开发者公告 + 开发者档案页（2026-12-14）

### 15.1 需求

- 首页进入后弹出一则「开发者公告」：告诉访客开发者正在筹备一款剧情 RPG 小游戏，视觉小说 /《拣爱》卡通风。
- 单独一页介绍开发者本人：GitHub（Li-Guijiang）、QQ（599575094）、微信（BlueArchive46BA），内容要完整。
- 开发者信息还要出现在全站合适位置，避免「不知道这个网站是谁做的」。

### 15.2 实现

**公告弹窗** `components/developer/DeveloperAnnouncement.tsx`

- 视觉小说式场景：黄昏渐变、月亮、星星、长椅、原创 SVG 开发猫（眨眼 / 摇尾 / 抱手柄）、飘落花瓣；
- 对话框 + 名字牌「李贵江 · 开发者」+ 打字机文字 + 进度点 + 点击继续；
- 4 段台词，结尾给出「期待一下 / 认识开发者 / 先随便逛逛」；
- 首次进入首页延迟 4.2s 自动弹出（等欢迎屏结束），关闭后 3 天内不再自动弹出
  （localStorage key：`yxl-dev-notice-2026-12`，值存时间戳）；
- `window.dispatchEvent(new CustomEvent("yxl:open-dev-announcement"))` 可手动重开（首页横幅、开发者页、关于页按钮均用它）；
- 支持 ESC 关闭、点击背景关闭、移动端弹窗（隐藏企划角标避免与标题重叠）。

**开发者页** `/developer`

- Hero：头像、姓名、@Li-Guijiang、职位、简介标签、GitHub / QQ / 微信（一键复制）、20 仓库 / 28 星 / 140 提交三项数据；
- 关于我 + 终端卡片（whoami / contact.json / status）；
- 技术栈四组（前端、后端运维、数据算法、3D 设计）；
- 游戏企划板块 PROJECT YXL-01《拾光 · 学院篇》（暂定名），含玩法标签与「再看一次开发公告」；
- 开源项目 8 个（DreamAI、YXL、CyberLife、YOLOv8 检测、智能制造、反诈 API、Dream-Space、TSP 算法对比），链接到 GitHub；
- 本站故事（技术栈 + 迭代说明，含 DeepSeek Harness 协作署名）、时间线、联系我、回到首页。

**全站露出**

- 导航新增「开发者」（Navbar + RadialMenu），桌面 1280 宽度下调整为 `px-1.5 xl:px-2` 不溢出；
- 首页搜索栏下方新增常驻「开发者企划横幅」（DeveloperSpotlight，可开公告 / 进开发者页）；
- 页脚新增「设计开发 · 李贵江」链接；
- 关于页：标题区新增开发者入口 + 正文底部开发者名片；
- 开发者资料集中在 `data/developer.ts`（数据快照 2026-12-14，来源 GitHub API），页面与公告共用。

### 15.3 视觉参考

- 《拣爱》/《Florence》的童话手绘、暖色调、纸感视觉小说气质（[拣爱 - 维基百科](https://zh.wikipedia.org/wiki/%E6%8B%A3%E7%88%B1)）；
- WebGAL 网页视觉小说引擎的对话框 / 选项 / 名字牌信息层级（[OpenWebGAL/WebGAL](https://github.com/OpenWebGAL/WebGAL)）；
- 全部插画（开发猫、场景、花瓣、光影）均为原创 SVG / CSS，不引入任何第三方游戏素材。

### 15.4 头像资源

- `李贵江.jpg` 裁成 360×360 的 `avatar.jpg`（14.8 KB），上传到服务器
  `/www/wwwroot/yxl/Kirameku/public/images/developer/avatar.jpg`；
- Next 的 public 目录存在构建期快照问题，和学院图片一样用 Nginx 直供：
  `/yxl/images/developer/` → alias 到 public 目录，缓存 7 天（见 `migration/nginx/liguijiang.com.conf.with-developer-alias`）。

### 15.5 部署与验证

- 构建产物 BUILD_ID：`hNPcYZy5ppw0fFTRISw_x`；`yxl-frontend` 重启后全部路由 200；
- `39-developer-e2e.py`：23/23 PASS（桌面弹窗自动出现 / 打字机推进 / 选择按钮 / 跳转开发者页 /
  姓名与社交信息 / 头像加载 / 游戏企划 / 技术栈 / QQ 复制 / 3 天内不重复 / 横幅重开 / 导航 1280 不溢出 /
  页脚署名 / 关于页名片 / 移动端弹窗与无横向溢出）；
- 顺手修复：`PhotoWallPreview.tsx` 历史编码损坏（注释与「暂无照片」文案乱码），已重写为正常 UTF-8；
- 重新打开公告：开发者页「再看一次开发公告」按钮；或清 localStorage 中 `yxl-dev-notice-2026-12`。


### 15.6 头像策略调整（2026-12-14 晚）

用户不希望站点使用证件照，并希望「别太张扬本人」，因此：
- 删除服务器与仓库中的证件照头像（/yxl/images/developer/avatar.jpg 已 404）；
- **图二（银发眼镜形象照）** 仅用于开发者页 Hero「真实本人介绍」区块（avatar-real.jpg，640×640，42 KB）；
- **图一（Q 版吐舌小动物）** 用于所有其他开发者露出：公告名字牌小头像、首页企划横幅、关于页名片、页脚署名
  （avatar-moe.jpg，296×296，15.7 KB，`data/developer.ts` 中 `avatar` / `avatarMoe` 两个字段区分）。
- E2E 增加断言：图二只在本人区出现、图一出现在公告/横幅/关于页、旧证件照 URL 404；28/28 PASS。


### 15.7 网名策略（2026-12-14）

用户希望「名字也按同样规则」：
- **真名 李贵江 仅出现在 `/developer` Hero 的本人介绍区**（与图二形象照一致）；
- **其他所有开发者露出统一使用网名 `Dream👀`**：公告名字牌与台词、首页企划横幅文案、关于页顶部署名与名片、页脚署名、开发者页底部署名、页面 metadata；
- `/developer` Hero 同时标注「网名 Dream👀」，关于我第一句写明「网名 Dream👀」，兼顾真实介绍与日常露出；
- E2E 增加断言：公告内不含真名、首页不出现真名、关于页使用网名、开发者页两者都在；32/32 PASS。


### 15.8 隐私与文案收敛（2026-12-14）

用户进一步要求：
- **不展示学校信息**：移除 Hero 学校标签，以及「关于我 / 现在在做 / 时间线」里的备赛等校园相关内容；
- **真名只出现一次**：仅 `/developer` Hero 标题「李贵江」；「关于我」正文不再重复真名，
  终端卡片 whoami、头像 alt、metadata 全部改为网名 Dream👀；
- **游戏企划不点名杨小丽**：公告第三段、`gameProject.description` 与项目卡描述改为通用叙事
  （「你会走过熟悉的走廊……拼成一个完整的故事」），开发者页不再出现「杨小丽」；
- 「关于我」文案重写为纯介绍（技术经历 + 长期维护站点的心意），无姓名、无学校；
- E2E 增加断言：真名计数=1、无学校文本、开发者页不提杨小丽；35/35 PASS。


---

## 十六、开发者公告留言板（公告专属，2026-12-14）

### 16.1 背景与问题

- 用户反馈「这次打开网站弹窗不见了」：旧实现用 localStorage 记录关闭时间，关闭后 3 天不再自动弹出，导致反复测试时看不到。
- 新需求：公告弹窗里要有**公告专属留言板**，位置显眼、吸引眼球；弹窗动画再升级。

### 16.2 后端：独立公告留言 API

新增表 `notice_message`（独立于普通留言板 `message`，只服务公告弹窗）：

| 字段 | 说明 |
| --- | --- |
| nickname | 昵称，最多 20 字，空则「路过的旅人」 |
| content | 留言正文，最多 120 字 |
| ip | 客户端 IP（限流用，不对外返回） |
| status | approved（默认） |
| created_at | 创建时间 |

接口（Nginx `/yxl/api/` → FastAPI `:8000/api/`）：

- `GET /api/notice-messages?limit=50`：最新在前；
- `GET /api/notice-messages/count`：总数（首页横幅展示）；
- `POST /api/notice-messages`：`{ nickname?, content }`；校验 1–120 字；
  同一 IP 6 秒内重复提交返回 429「留言太快啦」，每日上限 40 条。

实现文件：`app/models/notice_message.py`、`app/schemas/notice.py`、
`app/services/notice_service.py`、`app/api/notice_messages.py`；
并在 `app/models/__init__.py`、`app/schemas/__init__.py`、`app/api/router.py` 注册。
`SQLModel.metadata.create_all` 在重启时自动建表（参考 `migration/sql/notice_message.sql`）。

### 16.3 前端：视觉小说双栏弹窗 + 留言板

- **触发规则改为 sessionStorage**（`yxl-dev-notice-session-v2`）：每次浏览器会话自动弹一次，
  关闭后同标签页内不再打扰；旧的 3 天 localStorage 规则废弃；
- **布局**：桌面为左右两栏（左：VN 场景 + 对话框；右：公告留言板），移动端上下堆叠可滚动；
- **留言板显眼**：右侧整列固定存在，标题「公告留言板」+ 实时数量、顶部彩色流光条、
  场景右下角「N 条留言 →」角标（点击直接聚焦输入框）、结尾还有「去留言」按钮；
- **留言列表**：渐变首字母头像、昵称、相对时间、内容；最新在前；空状态「来写下第一条期待吧」；
- **输入区**：昵称 + 内容（0/120 计数）+ 发送按钮；Enter 发送；成功后同步插入列表并高亮 2.8 秒，
  飘出小爱心、Toast「留言已送达」；失败展示后端文案（如限流提示）；
- **接口**：`app/api/notice.ts`（getNoticeMessages / getNoticeMessageCount / createNoticeMessage），
  首页横幅读取总数显示「已有 N 条公告留言」。

### 16.4 动画升级

- 弹窗 spring 入场、月亮缩放淡入、开发猫从左滑入、开屏 14 片花瓣爆裂；
- 台词逐句 AnimatePresence 淡入淡出、打字机光标；
- 选项按钮 stagger 依次浮现、hover/tap 反馈；
- 留言卡片 layout 动画 + 新留言霓虹高亮、发送爱心粒子；
- 顶部流光渐变条、星星闪烁、云霞漂浮、花瓣循环飘落；
- `prefers-reduced-motion` 下自动关闭文字机与粒子动画。

### 16.5 部署与验证

- 后端：上传 4 个新文件 + 注册路由后 `pm2 restart yxl-backend`，`/api/health` 正常，自动建表；
- 前端：使用标准构建/部署流程，BUILD_ID `_WmIUvHwFxCYE9Xwf3y6e`；
- E2E 升级为 **40/40 PASS**：旧 3 天规则被忽略仍自动弹出、留言板可见、UI 提交成功并即时显示、
  服务端持久化、首页横幅留言数、移动端留言板可见、原有隐私/头像/导航断言全部保留；
- 测试留言通过 `42-clean-e2e-notice.sh` 清理（按关键词删除）。


### 15.9 网名修正：Dream（不带表情）（2026-12-14）

用户说明：真实姓名「李贵江」，英文名「Li-Guijiang」，代码网名/称号统一为 **Dream**，Dream 后面不带 👀。
- 站点侧：`data/developer.ts` 的 `nickname` 改为 `Dream`，公告名字牌/台词、关于页、页脚、metadata 全部同步；
- GitHub 个人主页 README 与自托管 SVG（terminal/typing）同步去除表情，GitHub 主页仓库见 `Li-Guijiang/Li-Guijiang`；
- 开发者 E2E 重新跑通 40/40；线上 BUILD_ID `bBaJj9xZHVcShP9cI7vpU`。
