import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

/** 留言表。表名固定，且只含 [a-z0-9_] 字符，不存在注入风险。 */
export const messagesTable = "lzl_messages";

/** 项目根目录（不依赖启动时的 cwd）。 */
export const siteRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

export async function loadConfig() {
  const raw = await readFile(join(siteRoot, "config", "db.json"), "utf8");
  const config = JSON.parse(raw);
  for (const key of ["host", "user", "password", "database"]) {
    if (typeof config[key] !== "string" || !config[key]) {
      throw new Error(`config/db.json 缺少字段：${key}`);
    }
  }
  return { port: 3306, ...config };
}

export function createPool(config) {
  return mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    charset: "utf8mb4",
    connectionLimit: 4,
    waitForConnections: true,
    enableKeepAlive: true,
    // 本机 MySQL 8.4 使用 caching_sha2_password；允许在未配置 TLS 的本机连接上取公钥。
    allowPublicKeyRetrieval: true
  });
}

export async function ensureSchema(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${messagesTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(24) NOT NULL,
      content VARCHAR(800) NOT NULL,
      ip_hash CHAR(64) NOT NULL DEFAULT '',
      is_visible TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_lzl_messages_created (is_visible, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}
