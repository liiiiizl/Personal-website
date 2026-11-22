# 李政霖 · 个人站

一个深色编辑风的个人网站：首页、关于、项目、联系，四页静态站点，无框架、无外部依赖（字体用系统字，封面是排版生成的，不需要图片）。

参考了 `http://114.55.169.242/personal-stack/` 的结构气质（纸张版式、超大标题、细分隔线、粘性预览），但样式、配色、动效和所有文案都是重新写的。

---

## 先看

最简单：双击 `index.html`。

想在手机上试、或者让剪贴板功能更正常，用自带的预览脚本（零依赖，只需要 Node）：

```powershell
cd D:\个人网站
node serve.mjs
```

然后访问 <http://127.0.0.1:8090/>。端口被占用时换一个：`node serve.mjs 8091`。

> 注意：这台机器上 **8080 已经被你之前的「深表学堂考勤系统」项目占用**（一个 `node server.js` 服务），所以不要用 8080，否则打开的是旧项目。
> 另外这里的 `python` 是 Microsoft Store 的占位程序，`python -m http.server` 跑不起来，用 `node serve.mjs` 就好。

---

## 文件结构

```
个人网站/
├─ index.html          首页：超大标题 / 精选作品 / 个人栈 / 做事顺序 / 现在
├─ about.html          关于：自述长文 / 工作方式四步 / 关注方向 / 时间线
├─ projects.html       项目：粘性封面预览 + 三条项目 + 详情面板 + 其他尝试
├─ contact.html        联系：邮箱微信复制 / 邮件生成器 / 常见问题
├─ assets/
│  ├─ style.css        设计系统：颜色、排版、组件、响应式、减少动效
│  ├─ site.js          交互：导航、滚动进度、淡入、封面视差、项目切换、复制、邮件
│  └─ favicon.svg      站点图标（「李」字标）
├─ preview/            预览截图，可删
├─ serve.mjs           本地预览服务（node serve.mjs，默认 8090）
└─ README.md
```

---

## 已填好的 / 还要你确认的

署名已统一换成「李政霖」（含 favicon）。下面这些文案还是我按你给的方向（家用电器「人走灯关」、网站搭建、邮箱、微信）起草的，HTML 里对应位置有 `<!-- 替换：… -->` 注释，发布前请按真实情况过一遍：

| 位置 | 文件 | 现在的内容 | 说明 |
| --- | --- | --- | --- |
| 站点署名 | 四个页面的 `<header>` 与 `<footer>` | `李政霖` | 已填好；要改名时全站搜索替换，并同步 `assets/favicon.svg`（或换一张 32×32 的 png） |
| 首页大标题 | `index.html` | `李政霖.` | 只改 `.mast-title-name` 里的文字即可；名字变长会自动缩小字号，不会撑破版面 |
| 一句话定位 | 全站 | 个人产品开发者 · 网站搭建 | 首页 `.mast-title-sub`、`<title>`、`<meta name="description">`、页脚 |
| 首页简介 | `index.html` | 「让灯知道人什么时候离开…」 | 两句话，保持口语 |
| 首页首屏状态 | `index.html` | 3 个项目在迭代 / 常驻 UTC+8 / 可接新项目 | 按真实情况改，或删掉整行 `.hero-meta` |
| 精选作品 | `index.html` | 人走灯关 / 一个人的建站流程 / 设备状态面板 | 标题、分类、一句说明；封面文字在 `.cover-sheet` 里 |
| 个人栈四行 | `index.html` | 关于我 / 项目 / 工作方式 / 联系 | 想加「工具」「知识」页时在这里加一行 |
| 做事顺序引言 | `index.html` | 「先把东西做到能用…」 | 换成你自己的原则，一句话足够 |
| 现在 | `index.html` | 在做 / 在学 / 可以聊 | 三格内容，建议每格 3 条、每条一行 |
| 关于长文 | `about.html` | 「我是李政霖，一个人做产品开发…」 | 两段：第一段是你是谁，第二段是你的做法 |
| 工作方式 | `about.html` | 01–04 四步 | 四步可以增删，`.step` 复制一份即可 |
| 关注方向 | `about.html` | 本地优先 / 可维护性 / 传感器 | 段落 + 标签，标签数量随意 |
| 时间线 | `about.html` | 现在 / 2025 / 2024 / 更早 | 年份用 `<time datetime="2025">2025</time>` |
| 三个项目 | `projects.html` | 人走灯关 / 建站流程 / 设备面板 | 一处标题要改三个地方：`gallery-frame` 封面、`project-row` 条目、`detail-panel` 详情 |
| 项目事实 | `projects.html` | 类型 / 状态 / 起点 / 涉及 | `<dl class="detail-facts">`，四格 |
| 其他尝试 | `projects.html` | 自动化脚本 / 页面模板 / 硬件小实验 | 三条，可以是没做成的 |
| 联系方式 | `contact.html` + 页脚 | 549435031@qq.com / Lzliiin0812 | 邮箱出现 5 次左右，建议全局搜索替换 |
| 在线时间 | `contact.html` | 10:00 – 23:00（UTC+8） | 示例，按真实作息改 |
| 状态标签 | `contact.html` | 可接新项目 | 不接的时候改成「暂不接新项目」并去掉 `.status` 的呼吸点 |
| 常见问题 | `contact.html` | 工期 / 报价 / 能不能自己改 / 数据在哪 | 四条都是示例答案，尤其报价和工期请按实际改 |
| 邮件收件人 | `assets/site.js` 顶部 | `OWNER_EMAIL = '549435031@qq.com'` | 邮件生成器用这个地址 |

---

## 改配色

颜色都在 `assets/style.css` 顶部的 `:root` 里，改这几个就够：

```css
--bg: #0e100e;        /* 页面底色 */
--ink: #efece0;       /* 主文字 */
--soft: #9ba193;      /* 次要文字 */
--faint: #858c7c;     /* 小标签、注释 */
--rule: #292f27;      /* 分隔线 */
--accent: #c6daa8;    /* 强调色：圆点、按钮、链接悬停 */
```

换成暖色（比如米白 + 赭石）时，记得把 `--accent` 的对比度保持在 4.5:1 以上；按钮文字色 `#0d100c` 写死在 `.btn-solid` 里。

字体栈在 `--serif` / `--sans` / `--mono`：中文标题优先 `Songti SC / SimSun`，Windows 上会落到宋体，macOS 上是宋体-简。

---

## 想加内容

**加一个项目**：在 `projects.html` 里复制三块，并保持 `data-work` / `data-frame` / `data-panel` 三个值一致：

1. `.work-canvas` 里加一个 `<div class="gallery-frame" data-frame="新项目">`，里面放 `.project-cover`（也可以直接放 `<img>`）；
2. `.portfolio-index` 里加一个 `<button class="project-row" data-work="新项目">`；
3. `.project-detail` 里加一个 `<section class="detail-panel" data-panel="新项目" id="新项目">`。

封面配色可以从 `.cover-lamp` / `.cover-studio` / `.cover-panel` 里复制一套，改 `background` 和 `color`。

**加一页**（比如「工具」）：复制 `about.html` 改内容，然后把四个页面 `<nav>` 里的链接一起补上，`aria-current="page"` 放在当前页。

**换封面图**：把 `.project-cover` 里的 `.cover-sheet` 整块替换成 `<img src="…" alt="">`，CSS 的 `aspect-ratio` 和 `overflow:hidden` 会处理裁切。

---

## 交互说明（都已实测）

- 顶部阅读进度线、导航当前页下划线、移动端「菜单」下拉（Esc 关闭）；
- 首屏标题随鼠标轻微移动光斑；封面随滚动做视差，尊重 `prefers-reduced-motion`；
- 内容进入视口淡入，且首屏内容直接显示，不依赖观察器（JS 失败也不会白屏）；
- 项目页：悬停/点击/键盘方向键切换，地址栏同步 `#lamp`、`#studio`、`#panel`，从首页卡片可以直接深链接到对应项目；
- 联系方式一键复制（无剪贴板权限时降级提示手动复制）；
- 邮件生成器：填三行 → 生成 `mailto:`，不经过任何服务器；空字段会提示。

---

## 部署

纯静态，任意静态托管都可以：

- **GitHub Pages**：推到仓库 → Settings → Pages → 选分支根目录；
- **Vercel / Netlify**：拖整个文件夹进去即可，无需构建命令；
- **阿里云 OSS / 腾讯云 COS**：开静态网站托管，入口 `index.html`。

部署前建议：换掉所有 `<!-- 替换 -->` 标记的内容；把 `<title>` 和 `meta description` 改成自己的；确认邮箱/微信无误。

---

## 一点说明

- 页面不加载任何第三方资源：没有字体 CDN、没有统计脚本、没有图片请求，断网也能完整打开；
- 所有「现在可以接」「1–2 天回复」「工期 1–2 周」这类承诺都是起草文案，发布前请按真实情况调整；
- `preview/` 是验收截图，可以删；删了不影响站点。
