# YXL

本仓库属于杨小丽，存放专属站点 [liguijiang.com/yxl](https://liguijiang.com/yxl) 的所有源码、图片和文字素材。写过无数接口，接收各式各样的请求，处理报错、清理过期缓存是常态。可和她一起备赛、一起调试代码的那些瞬间，我不想让它们被 GC 回收。很多藏在心底的想法没有写进提交日志，就像后台常驻的守护进程，安安静静运行在这里，不打扰、不推送，只等着她主动访问这条专属路由。

---

## 项目构成

| 路径 | 说明 |
| --- | --- |
| `public/index.html` | 站点主页面，CSS 与 JS 全内联，双击可独立打开 |
| `public/admin.html` | 留言管理页，线上访问 `/yxl/admin` |
| `public/images/` | 图集照片与头像，共 10 个文件、约 1.2 MB |
| `server.js` | 零依赖 Node 服务：静态托管、留言接口、限流、JSON 持久化 |
| `package.json` | 无任何 dependencies |
| `deploy/` | `nginx-yxl.conf`、`yxl-site.service` |
| `Dockerfile` | 容器化运行，留言数据挂载持久化 |

## 运行

```bash
node server.js                    # 默认 8080
PORT=8099 ADMIN_TOKEN=xxx node server.js
```

- 页面：`http://127.0.0.1:8080/`
- 管理：`http://127.0.0.1:8080/admin`
- 健康检查：`/api/health`

仅查看页面效果时，直接双击 `public/index.html`；此时留言板会提示需通过线上地址访问。

## 部署到 liguijiang.com/yxl

1. 上传代码至服务器 `/var/www/yxl`，无需 `npm install`；
2. 修改 `deploy/yxl-site.service` 中的 `ADMIN_TOKEN`，执行 `systemctl enable --now yxl-site`；
3. 将 `deploy/nginx-yxl.conf` 的 `location` 段合并进 `liguijiang.com` 的 `server` 块，执行 `nginx -t && systemctl reload nginx`；
4. 访问 `https://liguijiang.com/yxl/` 验收。

由 Node 直接承载子目录时，启动参数设为 `BASE_PATH=/yxl`；经 Nginx 剥离前缀时保持为空。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `api/comments?limit=100&offset=0` | 读取留言，倒序，最多 200 条 |
| `POST` | `api/comments` | 发表留言，请求体 `{ name, content }` |
| `DELETE` | `api/comments/:id` | 删除留言，需 `X-Admin-Token` |
| `GET` | `api/health` | 健康检查 |

防护：单 IP 10 分钟 5 条、每日 30 条，全站每小时 200 条；蜜罐字段、单条链接数限制、8 KB 请求体上限；留言以纯文本渲染，不做 HTML 解析。

## 内容维护

1. 文案与卡片：`public/index.html` 中「区域 B · 正文卡片」，整段复制即可新增卡片，`data-order` 决定入场顺序；
2. 照片：放入 `public/images/`，在图集中新增一行 `<figure class="shot">`，同步修改头部 `09 PHOTOS` 计数；
3. 配色：只改 `<style>` 开头的 `:root` 变量。

## 备案

页脚固定展示 `黔ICP备2026016307号-2` 并链接工信部备案系统，请勿删除。

## License

MIT
