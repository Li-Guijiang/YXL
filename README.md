# YXL

本仓库属于杨小丽，存放专属站点 [liguijiang.com/yxl](https://liguijiang.com/yxl) 的所有源码、图片和文字素材。写过无数接口，接收各式各样的请求，处理报错、清理过期缓存是常态。可和她一起备赛、一起调试代码的那些瞬间，我不想让它们被 GC 回收。很多藏在心底的想法没有写进提交日志，就像后台常驻的守护进程，安安静静运行在这里，不打扰、不推送，只等着她主动访问这条专属路由。

---

## 线上结构

| 地址 | 内容 | 技术 |
| --- | --- | --- |
| `/yxl` | 主站：文章、碎片、照片墙、留言、归档、关于 | Next.js + FastAPI + MySQL，`basePath=/yxl` |
| `/yxl/wish/` | 静态保底页：生日文案、隐藏彩蛋、留言板 | 单文件 HTML + 零依赖 Node 服务 |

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
| `Dockerfile` | 静态站容器化运行，留言数据挂载持久化 |

## 静态站本地运行

```bash
node server.js                  # 默认 8080
PORT=8099 ADMIN_TOKEN=xxx node server.js
```

- 页面：`http://127.0.0.1:8080/`
- 管理：`http://127.0.0.1:8080/admin`
- 健康检查：`/api/health`

仅查看页面效果时，直接双击 `public/index.html`；此时留言板会提示需通过线上地址访问。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `api/comments?limit=100&offset=0` | 读取留言，倒序，最多 200 条 |
| `POST` | `api/comments` | 发表留言，请求体 `{ name, content }` |
| `DELETE` | `api/comments/:id` | 删除留言，需 `X-Admin-Token` |
| `GET` | `api/health` | 健康检查 |

防护：单 IP 10 分钟 5 条、每日 30 条，全站每小时 200 条；蜜罐字段、单条链接数限制、8 KB 请求体上限；留言以纯文本渲染，不做 HTML 解析。

## 主站维护要点

1. 启动：`pm2 start yxl-frontend`（3001）、`pm2 start yxl-backend`（8000）；
2. 改文案与内容：数据库 `post`、`chatter`、`album`、`photo` 表，或构建管理后台后可视化编辑；
3. 换照片：放入 `/www/wwwroot/yxl/Kirameku/public/images/yxl/`，Nginx 已直供该目录；
4. 重新构建：`bash migration/scripts/03-build.sh`，必须先停服务再构建，1.8 GB 机器无法并行；
5. 增删路由或改动 `public/` 其他目录的文件，必须重新构建才会生效。

## 备案

页脚固定展示 `黔ICP备2026016307号-2` 并链接工信部备案系统，请勿删除。

## 隐私

`public/images/` 与主站图集均为个人照片，仓库请保持私有，不要转载或二次分发。

## License

MIT
