# 李政霖 · 个人网站

一套无框架、无构建步骤的中文个人作品集，包含个人介绍、精选作品、做事方式、留言板和联系方式。
页面是纯 HTML / CSS / JavaScript，留言板由零依赖的 Node 服务和 MySQL 支撑。

## 本地预览

```powershell
npm install
npm start
```

打开 <http://127.0.0.1:4173/>。

也可以直接运行 `node serve.mjs`（等价于 `npm start`），或指定端口：`node serve.mjs 8080`。

## 留言板

- 页面第 04 区块是留言板，访客可以留下昵称和内容，最新 6 条会公开展示。
- 接口：
  - `GET /api/health`：数据库健康检查，返回留言总数。
  - `GET /api/messages?limit=6`：读取公开留言（`limit` 最大 30）。
  - `POST /api/messages`：提交留言，JSON 形如 `{ "name": "昵称", "content": "内容" }`。
- 服务端会校验长度、过滤控制字符、限制链接数量，并按 IP 做频率限制（15 秒内 1 条，每小时最多 10 条）。
- 留言通过 `textContent` 渲染，HTML 不会被执行。

## 数据库

连接信息放在 `config/db.json`（已被 `.gitignore` 忽略，不进仓库）。可从 `config/db.example.json` 复制一份：

```json
{
  "host": "127.0.0.1",
  "port": 3306,
  "user": "your_db_user",
  "password": "your_db_password",
  "database": "your_database"
}
```

初始化表和检查连接：

```powershell
npm run db:init
```

当前本机环境说明：

- 数据库是 MySQL 8.4（Windows 服务 `MySQL84`）。
- 账号 `daigou_app` 只对 `daigou` 库有权限，因此留言表建在 `daigou` 库中，表名 `lzl_messages`（与代购项目的 `dg_` 表互不影响）。
- 如果以后换成有建库权限的账号，可以把 `config/db.json` 的 `database` 改成独立库名，再跑一次 `npm run db:init`。

表结构：`id`、`name`、`content`、`ip_hash`（不存原始 IP）、`is_visible`、`created_at`。

### 管理留言

```sql
-- 查看最新留言
SELECT id, name, content, is_visible, created_at FROM daigou.lzl_messages ORDER BY id DESC;

-- 隐藏一条留言（不删除）
UPDATE daigou.lzl_messages SET is_visible = 0 WHERE id = 1;

-- 恢复显示
UPDATE daigou.lzl_messages SET is_visible = 1 WHERE id = 1;

-- 删除一条
DELETE FROM daigou.lzl_messages WHERE id = 1;
```

## 文件

- `index.html`：页面内容
- `assets/style.css`：版式、项目插画、留言板和响应式样式
- `assets/site.js`：导航、滚动动效、项目详情、复制和留言板交互
- `assets/favicon.svg`：站点图标
- `serve.mjs`：静态服务 + 留言板 API
- `lib/db.mjs`：MySQL 连接池与建表
- `scripts/init-db.mjs`：初始化数据库
- `config/db.json`：本地数据库连接信息（不提交）

## 修改内容

- 姓名、简介与联系方式直接修改 `index.html`。
- 三个作品卡片的文案在 `index.html`，弹窗详情在 `assets/site.js` 的 `projects` 对象中。
- 主色、字体和间距集中在 `assets/style.css` 顶部的 `:root`。

## 部署

留言板需要 Node 服务和 MySQL，不能再把整个目录直接传到纯静态托管。

- 服务器安装 Node.js 18+，把项目上传后执行 `npm install --omit=dev`。
- 在服务器上创建 `config/db.json`（内容不要提交），执行 `npm run db:init`。
- 用 `node serve.mjs` 或进程管理器（systemd / pm2）常驻运行。
- 服务默认只监听 `127.0.0.1:4173`，对外部署时建议用 Nginx 反向代理，而不是直接改监听地址。
