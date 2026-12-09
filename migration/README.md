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

1. **管理后台不可用**：`/yxl/admin` 由 FastAPI 挂载 `Kirameku-backend/admin/dist`，仓库仅有 Vue 源码，未构建产物。需要后台时执行 `cd admin && pnpm install && pnpm build` 后重启后端；当前内容通过 API/数据库维护。
2. **小说模块**：`/novel` 依赖独立阅读服务（默认 8085），迁移前即未运行，页面可打开但列表为空。
3. **图片追加需重建或直供**：Next 构建期会快照 `public/` 目录，构建后新增的图片由 Nginx `location /yxl/images/yxl/` 直接提供；其他目录新增文件仍需重新构建。
4. **构建内存**：1.8 GB 机器必须串行构建，且构建期间页面不可用（约 40 秒）。
5. **备案**：页脚已写 `黔ICP备2026016307号-2`；公安联网备案号属旧域名，未沿用，避免张冠李戴。
