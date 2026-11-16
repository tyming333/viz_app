const http = require("node:http");
const fs = require("node:fs/promises");
const { createReadStream } = require("node:fs");
const { pipeline } = require("node:stream/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { absoluteImagePath, txtPath } = require("./yolo-export-core.js");

const host = "127.0.0.1";
const port = 8765;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const imageTypes = { ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".gif": "gif", ".webp": "webp", ".bmp": "bmp", ".tif": "tiff", ".tiff": "tiff", ".avif": "avif" };
let exporting = false;

async function localImage(name) {
  const file = absoluteImagePath(name);
  if (!path.isAbsolute(file) || (process.platform === "win32" && /^\/(?!\/)/.test(file))) {
    throw new Error("图片路径与本机系统不匹配");
  }
  // Open regular image files only.
  if (!(await fs.stat(file)).isFile()) throw new Error("图片路径不是文件");
  return file;
}

async function writeLabels(outputs) {
  if (!Array.isArray(outputs) || !outputs.length) throw new Error("没有可导出的图片");
  const destinations = new Set(), files = [];
  for (const { image, text } of outputs) {
    try {
      const source = await localImage(image);
      if (typeof text !== "string") throw new Error("TXT 内容无效");
      const target = txtPath(source);
      const parent = await fs.realpath(path.dirname(target));
      const destination = path.join(parent, path.basename(target));
      const key = process.platform === "win32" ? destination.toLowerCase() : destination;
      if (destinations.has(key)) throw new Error("与其他图片共用同一个 TXT 路径");
      destinations.add(key);
      files.push({ target, destination, text });
    } catch (error) {
      throw new Error(image + "： " + error.message);
    }
  }

  let written = 0;
  for (const { target, destination, text } of files) {
    const temporary = path.join(path.dirname(destination), ".viz-yolo-" + randomUUID() + ".tmp");
    try {
      await fs.writeFile(temporary, text, { encoding: "utf8", flag: "wx" });
      await fs.rename(temporary, destination);
      written++;
    } catch (error) {
      await fs.rm(temporary, { force: true }).catch(() => {});
      throw new Error("已写入 " + written + " 个 TXT。写入 " + target + " 失败： " + error.message);
    }
  }
  return { written };
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

async function handleLocalApi(req, res) {
  const authority = host + ":" + req.socket.localPort;
  const url = new URL(req.url, "http://" + authority);
  if (!url.pathname.startsWith("/api/viz-local/")) return false;
  try {
    if (req.headers.host !== authority || req.headers["sec-fetch-site"] !== "same-origin") {
      sendJson(res, 403, { error: "请从本机服务页面发起操作" });
    } else if (req.method === "GET" && url.pathname === "/api/viz-local/image") {
      const file = await localImage(url.searchParams.get("path") || "");
      const stream = createReadStream(file);
      await new Promise((resolve, reject) => stream.once("open", resolve).once("error", reject));
      res.writeHead(200, { "Content-Type": "image/" + imageTypes[path.extname(file).toLowerCase()], "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      await pipeline(stream, res);
    } else if (req.method === "POST" && url.pathname === "/api/viz-local/yolo" &&
               req.headers.origin === url.origin && req.headers["content-type"] === "application/json") {
      if (exporting) throw new Error("另一次 YOLO 导出正在进行");
      exporting = true;
      try {
        req.setEncoding("utf8");
        let body = "";
        for await (const chunk of req) body += chunk;
        sendJson(res, 200, await writeLabels(JSON.parse(body)));
      } finally {
        exporting = false;
      }
    } else {
      sendJson(res, 404, { error: "未知的本地服务请求" });
    }
  } catch (error) {
    if (!res.headersSent && !res.destroyed) sendJson(res, 400, { error: error.message });
  }
  return true;
}

if (require.main === module) {
  http.createServer(async (req, res) => {
    try {
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      if (await handleLocalApi(req, res)) return;
      const url = new URL(req.url, "http://" + host);
      const pathname = decodeURIComponent(url.pathname);
      const file = path.resolve(__dirname, "." + (pathname.endsWith("/") ? pathname + "index.html" : pathname));
      const type = types[path.extname(file)];
      if (req.method !== "GET" || !type || !file.startsWith(__dirname + path.sep) ||
          pathname.split("/").some(part => part.startsWith("."))) {
        res.writeHead(404).end();
        return;
      }
      let body = await fs.readFile(file);
      if (file === path.join(__dirname, "index.html")) {
        body = body.toString().replace("<head>", "<head><script>window.vizLocalFiles = " + JSON.stringify(process.platform) + ";</script>");
      }
      res.writeHead(200, { "Content-Type": type + "; charset=utf-8" }).end(body);
    } catch (error) {
      res.writeHead(error.code === "ENOENT" ? 404 : 500).end();
    }
  }).listen(port, host, () => console.log("打开 http://" + host + ":" + port));
}

module.exports = { handleLocalApi };
