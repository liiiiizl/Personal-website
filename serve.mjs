import { createHash } from "node:crypto";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createPool, ensureSchema, loadConfig, messagesTable } from "./lib/db.mjs";

const port = Number(process.argv[2]) || Number(process.env.PORT) || 4173;
const root = resolve(fileURLToPath(new URL(".", import.meta.url)));

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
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

/* ---------- 留言板 API ---------- */

const rateBuckets = new Map();
const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX_PER_WINDOW = 10;
const RATE_MIN_GAP_MS = 15 * 1000;

const server = createServer(async (request, response) => {
  try {
    const host = request.headers.host || "127.0.0.1";
    const url = new URL(request.url || "/", `http://${host}`);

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

/* ---------- 工具函数 ---------- */

function toMessage(row) {
  return { id: Number(row.id), name: row.name, content: row.content, ts: Number(row.ts) };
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
  const forwarded = request.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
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

/* ---------- 静态资源 ---------- */

function serveStatic(request, response, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    notFound(response);
    return;
  }

  let filePath = resolve(root, "." + decoded);
  if (filePath !== root && !filePath.startsWith(root + sep)) {
    notFound(response);
    return;
  }

  if (decoded === "/" || (existsSync(filePath) && statSync(filePath).isDirectory())) {
    filePath = join(filePath, "index.html");
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    notFound(response);
    return;
  }

  const stat = statSync(filePath);
  response.writeHead(200, {
    "Content-Type": mimeTypes[extname(filePath).toLowerCase()] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff"
  });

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
