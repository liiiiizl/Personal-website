import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  adminCookieName,
  buildExpiredSessionCookie,
  buildSessionCookie,
  createSession,
  loadAdminConfig,
  parseCookies,
  passwordMatches,
  verifySession
} from "./lib/admin.mjs";
import { createPool, ensureSchema, loadConfig, messagesTable } from "./lib/db.mjs";
import { loadSiteConfig } from "./lib/site.mjs";

const port = Number(process.argv[2]) || Number(process.env.PORT) || 4173;
const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const siteConfig = await loadSiteConfig(port);

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};

const config = await loadConfig();
const pool = createPool(config);

await ensureSchema(pool).then(
  () => console.log(`数据库已连接：${config.host}:${config.port}/${config.database}.${messagesTable}`),
  (error) => console.error(`数据库连接失败：${error.message}`)
);

let adminConfig = null;
try {
  adminConfig = await loadAdminConfig();
  console.log("留言管理后台已启用：/admin");
} catch (error) {
  console.error(`留言管理后台未启用：${error.message}`);
}

/* ---------- 留言板 API ---------- */

const rateBuckets = new Map();
const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX_PER_WINDOW = 10;
const RATE_MIN_GAP_MS = 15 * 1000;

const loginFailures = new Map();
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;

const server = createServer(async (request, response) => {
  try {
    const host = request.headers.host || "127.0.0.1";
    const url = new URL(request.url || "/", `http://${host}`);

    if (url.pathname === "/sitemap.xml" || url.pathname === "/robots.txt") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" });
        response.end("405 · 方法不允许");
        return;
      }
      serveSeoFile(request, response, url.pathname);
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" });
      response.end("405 · 方法不允许");
      return;
    }

    serveStatic(request, response, url.pathname);
  } catch (error) {
    console.error(`[${request.method} ${request.url}]`, error);
    if (response.headersSent) {
      response.destroy();
      return;
    }
    const isApi = String(request.url || "").startsWith("/api/");
    if (isApi) {
      sendJson(response, 500, { ok: false, message: "服务器出错了，请稍后再试。" });
    } else {
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("500 · 服务器内部错误");
    }
  }
});

async function handleApi(request, response, url) {
  if (url.pathname.startsWith("/api/admin/")) {
    return handleAdminApi(request, response, url);
  }

  if (url.pathname === "/api/health") {
    if (request.method !== "GET") return methodNotAllowed(response, "GET");
    try {
      const [rows] = await pool.query(`SELECT COUNT(*) AS total FROM ${messagesTable} WHERE is_visible = 1`);
      sendJson(response, 200, {
        ok: true,
        db: true,
        messages: Number(rows[0].total),
        time: new Date().toISOString()
      });
    } catch (error) {
      console.error("健康检查失败：", error.message);
      sendJson(response, 503, { ok: false, db: false, time: new Date().toISOString() });
    }
    return;
  }

  if (url.pathname === "/api/messages") {
    if (request.method === "GET") return listMessages(response, url);
    if (request.method === "POST") return createMessage(request, response);
    return methodNotAllowed(response, "GET, POST");
  }

  sendJson(response, 404, { ok: false, message: "接口不存在" });
}

async function listMessages(response, url) {
  const requested = Number.parseInt(url.searchParams.get("limit") ?? "8", 10);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 30) : 8;

  try {
    const [rows] = await pool.query(
      `SELECT id, name, content, UNIX_TIMESTAMP(created_at) AS ts
         FROM ${messagesTable}
        WHERE is_visible = 1
        ORDER BY id DESC
        LIMIT ?`,
      [limit]
    );
    const [counts] = await pool.query(
      `SELECT COUNT(*) AS total FROM ${messagesTable} WHERE is_visible = 1`
    );

    sendJson(response, 200, {
      ok: true,
      total: Number(counts[0].total),
      messages: rows.map(toMessage)
    });
  } catch (error) {
    console.error("读取留言失败：", error.message);
    sendJson(response, 503, { ok: false, message: "留言暂时读不出来，请稍后再试。" });
  }
}

async function createMessage(request, response) {
  let body;
  try {
    body = await readJson(request, 16 * 1024);
  } catch (error) {
    const status = error.statusCode === 413 ? 413 : 400;
    sendJson(response, status, {
      ok: false,
      message: status === 413 ? "留言太长了，精简一下吧。" : "请求格式不对。"
    });
    return;
  }

  // 隐藏的蜜罐字段：真人看不见，填写者视为机器人。
  if (typeof body.website === "string" && body.website.trim()) {
    sendJson(response, 200, { ok: true, message: "收到了。" });
    return;
  }

  const name = cleanText(body.name, 24) || "匿名访客";
  const content = cleanText(body.content, 800);

  if (!content) {
    sendJson(response, 400, { ok: false, message: "还没写内容呢。" });
    return;
  }

  if (countLinks(content) > 3) {
    sendJson(response, 400, { ok: false, message: "留言里的链接有点多，删掉几条再发吧。" });
    return;
  }

  const ipHash = hashIp(clientIp(request));
  const limited = checkRate(ipHash);
  if (limited) {
    response.setHeader("Retry-After", String(limited.retryAfter));
    sendJson(response, 429, {
      ok: false,
      message: `慢一点，${limited.retryAfter} 秒后再发。`,
      retryAfter: limited.retryAfter
    });
    return;
  }

  try {
    const [result] = await pool.query(
      `INSERT INTO ${messagesTable} (name, content, ip_hash) VALUES (?, ?, ?)`,
      [name, content, ipHash]
    );
    const [rows] = await pool.query(
      `SELECT id, name, content, UNIX_TIMESTAMP(created_at) AS ts FROM ${messagesTable} WHERE id = ?`,
      [result.insertId]
    );

    sendJson(response, 201, { ok: true, message: "收到了，谢谢你。", item: toMessage(rows[0]) });
  } catch (error) {
    console.error("写入留言失败：", error.message);
    sendJson(response, 503, { ok: false, message: "留言暂时存不进去，请稍后再试。" });
  }
}

/* ---------- 管理后台 API ---------- */

async function handleAdminApi(request, response, url) {
  response.setHeader("X-Robots-Tag", "noindex, nofollow");

  if (url.pathname === "/api/admin/login") {
    if (request.method !== "POST") return methodNotAllowed(response, "POST");
    return adminLogin(request, response);
  }

  if (url.pathname === "/api/admin/logout") {
    if (request.method !== "POST") return methodNotAllowed(response, "POST");
    return adminLogout(request, response);
  }

  if (url.pathname === "/api/admin/session") {
    if (request.method !== "GET") return methodNotAllowed(response, "GET");
    if (!adminConfig) {
      sendJson(response, 503, { authenticated: false, message: "管理后台未配置。" });
      return;
    }
    const authenticated = isAdminAuthenticated(request);
    sendJson(response, 200, { authenticated });
    return;
  }

  if (!requireAdmin(request, response)) return;

  if (url.pathname === "/api/admin/messages") {
    if (request.method !== "GET") return methodNotAllowed(response, "GET");
    return listAdminMessages(request, response, url);
  }

  const match = url.pathname.match(/^\/api\/admin\/messages\/(\d+)$/);
  if (match) {
    const id = Number(match[1]);
    if (request.method === "PATCH") return updateAdminMessage(request, response, id);
    if (request.method === "DELETE") return deleteAdminMessage(request, response, id);
    return methodNotAllowed(response, "PATCH, DELETE");
  }

  sendJson(response, 404, { ok: false, message: "接口不存在" });
}

async function adminLogin(request, response) {
  if (!adminConfig) {
    sendJson(response, 503, { ok: false, message: "管理后台未配置。" });
    return;
  }

  if (!isSameOrigin(request)) {
    sendJson(response, 403, { ok: false, message: "请求来源不正确。" });
    return;
  }

  let body;
  try {
    body = await readJson(request, 4 * 1024);
  } catch {
    sendJson(response, 400, { ok: false, message: "请求格式不对。" });
    return;
  }

  const ip = clientIp(request);
  const limited = checkLoginLimit(ip);
  if (limited) {
    response.setHeader("Retry-After", String(limited.retryAfter));
    sendJson(response, 429, {
      ok: false,
      message: `尝试次数太多，${limited.retryAfter} 秒后再试。`,
      retryAfter: limited.retryAfter
    });
    return;
  }

  if (typeof body.password !== "string" || !passwordMatches(body.password, adminConfig.password)) {
    registerLoginFailure(ip);
    sendJson(response, 401, { ok: false, message: "密码不对。" });
    return;
  }

  clearLoginFailures(ip);
  const { token, maxAge } = createSession(adminConfig.sessionSecret, adminConfig.sessionHours);
  const secure = request.headers["x-forwarded-proto"] === "https";
  response.setHeader("Set-Cookie", buildSessionCookie(token, maxAge, secure));
  sendJson(response, 200, { ok: true, expiresIn: maxAge });
}

function adminLogout(request, response) {
  if (!isSameOrigin(request)) {
    sendJson(response, 403, { ok: false, message: "请求来源不正确。" });
    return;
  }

  const secure = request.headers["x-forwarded-proto"] === "https";
  response.setHeader("Set-Cookie", buildExpiredSessionCookie(secure));
  sendJson(response, 200, { ok: true });
}

function isAdminAuthenticated(request) {
  if (!adminConfig) return false;
  const cookies = parseCookies(request.headers.cookie || "");
  return verifySession(cookies[adminCookieName], adminConfig.sessionSecret);
}

function requireAdmin(request, response) {
  if (!adminConfig) {
    sendJson(response, 503, { ok: false, authenticated: false, message: "管理后台未配置。" });
    return false;
  }
  if (!isAdminAuthenticated(request)) {
    sendJson(response, 401, { ok: false, authenticated: false, message: "请先登录。" });
    return false;
  }
  return true;
}

function isSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  const host = request.headers.host;
  if (!host) return false;
  return origin === `http://${host}` || origin === `https://${host}`;
}

function checkLoginLimit(key) {
  const entry = loginFailures.get(key);
  if (!entry) return null;

  const now = Date.now();
  if (now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginFailures.delete(key);
    return null;
  }
  if (entry.count < LOGIN_MAX_FAILURES) return null;

  return { retryAfter: Math.ceil((LOGIN_WINDOW_MS - (now - entry.firstAt)) / 1000) };
}

function registerLoginFailure(key) {
  const now = Date.now();
  const entry = loginFailures.get(key);

  if (!entry || now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginFailures.set(key, { firstAt: now, count: 1 });
  } else {
    entry.count += 1;
  }

  if (loginFailures.size > 1000) {
    for (const [ip, value] of loginFailures) {
      if (now - value.firstAt > LOGIN_WINDOW_MS) loginFailures.delete(ip);
    }
  }
}

function clearLoginFailures(key) {
  loginFailures.delete(key);
}

async function listAdminMessages(request, response, url) {
  const filter = url.searchParams.get("filter") || "all";
  const q = (url.searchParams.get("q") || "").trim().slice(0, 60);
  const requestedPage = Number.parseInt(url.searchParams.get("page") || "1", 10);
  const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
  const pageSize = 20;

  const clauses = [];
  const params = [];

  if (filter === "visible") clauses.push("is_visible = 1");
  else if (filter === "hidden") clauses.push("is_visible = 0");

  if (q) {
    const like = `%${escapeLike(q)}%`;
    clauses.push("(name LIKE ? OR content LIKE ?)");
    params.push(like, like);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  try {
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM ${messagesTable} ${where}`,
      params
    );
    const total = Number(countRows[0].total);
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, pages);
    const offset = (currentPage - 1) * pageSize;

    const [rows] = await pool.query(
      `SELECT id, name, content, is_visible, UNIX_TIMESTAMP(created_at) AS ts
         FROM ${messagesTable} ${where}
        ORDER BY id DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    const [statRows] = await pool.query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(is_visible = 1), 0) AS visible,
              COALESCE(SUM(is_visible = 0), 0) AS hidden,
              COALESCE(SUM(created_at >= CURDATE()), 0) AS today
         FROM ${messagesTable}`
    );
    const stats = statRows[0];

    sendJson(response, 200, {
      ok: true,
      messages: rows.map(adminMessage),
      total,
      page: currentPage,
      pages,
      stats: {
        total: Number(stats.total),
        visible: Number(stats.visible),
        hidden: Number(stats.hidden),
        today: Number(stats.today)
      }
    });
  } catch (error) {
    console.error("后台读取留言失败：", error.message);
    sendJson(response, 503, { ok: false, message: "读取留言失败，请稍后再试。" });
  }
}

async function updateAdminMessage(request, response, id) {
  if (!isSameOrigin(request)) {
    sendJson(response, 403, { ok: false, message: "请求来源不正确。" });
    return;
  }

  let body;
  try {
    body = await readJson(request, 4 * 1024);
  } catch {
    sendJson(response, 400, { ok: false, message: "请求格式不对。" });
    return;
  }

  if (typeof body.visible !== "boolean") {
    sendJson(response, 400, { ok: false, message: "visible 必须是布尔值。" });
    return;
  }

  try {
    const [rows] = await pool.query(`SELECT id FROM ${messagesTable} WHERE id = ?`, [id]);
    if (rows.length === 0) {
      sendJson(response, 404, { ok: false, message: "留言不存在。" });
      return;
    }

    await pool.query(
      `UPDATE ${messagesTable} SET is_visible = ? WHERE id = ?`,
      [body.visible ? 1 : 0, id]
    );
    sendJson(response, 200, { ok: true, id, visible: body.visible });
  } catch (error) {
    console.error("后台更新留言失败：", error.message);
    sendJson(response, 503, { ok: false, message: "更新失败，请稍后再试。" });
  }
}

async function deleteAdminMessage(request, response, id) {
  if (!isSameOrigin(request)) {
    sendJson(response, 403, { ok: false, message: "请求来源不正确。" });
    return;
  }

  try {
    const [result] = await pool.query(`DELETE FROM ${messagesTable} WHERE id = ?`, [id]);
    if (result.affectedRows === 0) {
      sendJson(response, 404, { ok: false, message: "留言不存在。" });
      return;
    }
    sendJson(response, 200, { ok: true, id });
  } catch (error) {
    console.error("后台删除留言失败：", error.message);
    sendJson(response, 503, { ok: false, message: "删除失败，请稍后再试。" });
  }
}

/* ---------- 工具函数 ---------- */

function toMessage(row) {
  return { id: Number(row.id), name: row.name, content: row.content, ts: Number(row.ts) };
}

function adminMessage(row) {
  return {
    id: Number(row.id),
    name: row.name,
    content: row.content,
    visible: Boolean(row.is_visible),
    ts: Number(row.ts)
  };
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function cleanText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

function countLinks(text) {
  return (text.match(/(?:https?:\/\/|www\.)\S+/gi) || []).length;
}

function clientIp(request) {
  // 只有显式配置了反向代理时才信任 X-Forwarded-For，避免被伪造。
  if (process.env.TRUST_PROXY === "1") {
    const forwarded = request.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
      return forwarded.split(",")[0].trim();
    }
  }
  return request.socket.remoteAddress || "unknown";
}

function hashIp(ip) {
  return createHash("sha256")
    .update(`${ip}|${process.env.SITE_IP_SALT || "lzl-portfolio"}`)
    .digest("hex");
}

function checkRate(key) {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket) {
    bucket = { lastAt: 0, hits: [] };
    rateBuckets.set(key, bucket);
  }

  bucket.hits = bucket.hits.filter((time) => now - time < RATE_WINDOW_MS);

  const gap = now - bucket.lastAt;
  if (gap < RATE_MIN_GAP_MS) {
    return { retryAfter: Math.ceil((RATE_MIN_GAP_MS - gap) / 1000) };
  }

  if (bucket.hits.length >= RATE_MAX_PER_WINDOW) {
    return { retryAfter: Math.ceil((RATE_WINDOW_MS - (now - bucket.hits[0])) / 1000) };
  }

  bucket.lastAt = now;
  bucket.hits.push(now);

  if (rateBuckets.size > 2000) {
    for (const [bucketKey, value] of rateBuckets) {
      if (now - value.lastAt > RATE_WINDOW_MS) rateBuckets.delete(bucketKey);
    }
  }

  return null;
}

function readJson(request, limit) {
  return new Promise((resolvePromise, rejectPromise) => {
    let size = 0;
    const chunks = [];

    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        rejectPromise(Object.assign(new Error("payload too large"), { statusCode: 413 }));
        request.resume();
        return;
      }
      chunks.push(chunk);
    });

    request.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolvePromise(text ? JSON.parse(text) : {});
      } catch {
        rejectPromise(Object.assign(new Error("invalid json"), { statusCode: 400 }));
      }
    });

    request.on("error", rejectPromise);
  });
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(body);
}

function methodNotAllowed(response, allow) {
  const body = JSON.stringify({ ok: false, message: "方法不允许" });
  response.writeHead(405, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    Allow: allow,
    "X-Content-Type-Options": "nosniff"
  });
  response.end(body);
}

/* ---------- SEO 文件 ---------- */

function serveSeoFile(request, response, pathname) {
  const isSitemap = pathname === "/sitemap.xml";
  const lastmod = new Date().toISOString().slice(0, 10);
  const body = isSitemap
    ? `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeXml(siteConfig.url)}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`
    : `User-agent: *
Disallow: /admin

Sitemap: ${siteConfig.url}/sitemap.xml
`;

  response.writeHead(200, {
    "Content-Type": isSitemap ? "application/xml; charset=utf-8" : "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff"
  });

  if (request.method === "HEAD") response.end();
  else response.end(body);
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---------- 静态资源 ---------- */

function serveStatic(request, response, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    notFound(response);
    return;
  }

  const isAdminPage = decoded === "/admin" || decoded === "/admin/" || decoded === "/admin.html";
  let filePath = isAdminPage ? join(root, "admin.html") : resolve(root, "." + decoded);

  if (!isAdminPage && filePath !== root && !filePath.startsWith(root + sep)) {
    notFound(response);
    return;
  }

  if (!isAdminPage && (decoded === "/" || (existsSync(filePath) && statSync(filePath).isDirectory()))) {
    filePath = join(filePath, "index.html");
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    notFound(response);
    return;
  }

  const stat = statSync(filePath);
  const headers = {
    "Content-Type": mimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff"
  };

  if (isAdminPage) {
    headers["Cache-Control"] = "no-store";
    headers["X-Robots-Tag"] = "noindex, nofollow";
    headers["X-Frame-Options"] = "DENY";
    headers["Referrer-Policy"] = "no-referrer";
    headers["Content-Security-Policy"] =
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
  }

  if (extname(filePath).toLowerCase() === ".html") {
    const html = readFileSync(filePath, "utf8").replaceAll("__SITE_URL__", siteConfig.url);
    const body = Buffer.from(html, "utf8");
    headers["Content-Type"] = "text/html; charset=utf-8";
    headers["Content-Length"] = body.length;
    response.writeHead(200, headers);
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    response.end(body);
    return;
  }

  response.writeHead(200, headers);

  if (request.method === "HEAD") {
    response.end();
    return;
  }

  createReadStream(filePath).pipe(response);
}

function notFound(response) {
  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("404 · 页面不存在");
}

server.listen(port, "127.0.0.1", () => {
  console.log(`个人网站已启动：http://127.0.0.1:${port}/`);
  console.log(`健康检查：http://127.0.0.1:${port}/api/health`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
  });
}
