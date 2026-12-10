import { createPool, ensureSchema, loadConfig, messagesTable } from "../lib/db.mjs";

const config = await loadConfig();
const pool = createPool(config);

try {
  await ensureSchema(pool);
  const [rows] = await pool.query(`SELECT COUNT(*) AS total FROM ${messagesTable} WHERE is_visible = 1`);
  console.log(`✓ 数据库已连接：${config.host}:${config.port}/${config.database}`);
  console.log(`✓ 留言表就绪：${messagesTable}（当前 ${rows[0].total} 条）`);
} catch (error) {
  console.error("✗ 初始化失败：", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
