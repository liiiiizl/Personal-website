import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { siteRoot } from "./db.mjs";

/**
 * 站点对外地址。部署时把 config/site.json 的 url 改成正式域名，
 * canonical、og:url、og:image、sitemap 和 robots 会自动跟着变。
 */
export async function loadSiteConfig(fallbackPort) {
  let config = {};

  try {
    config = JSON.parse(await readFile(join(siteRoot, "config", "site.json"), "utf8"));
  } catch {
    // 没有配置文件时退回本机地址。
  }

  let url =
    typeof config.url === "string" && config.url.trim()
      ? config.url.trim()
      : `http://127.0.0.1:${fallbackPort}`;

  try {
    url = new URL(url).toString();
  } catch {
    url = `http://127.0.0.1:${fallbackPort}`;
  }

  return { url: url.replace(/\/+$/, "") };
}
