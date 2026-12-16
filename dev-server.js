const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const describeScene = require("./api/describe.js");

function loadLocalEnvironment() {
  const file = path.join(__dirname, ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const name = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (value.length > 1 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) {
      value = value.slice(1, -1);
    }
    if (!Object.prototype.hasOwnProperty.call(process.env, name)) process.env[name] = value;
  }
}

function readJsonBody(req, res) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 4_100_100 && !settled) {
        settled = true;
        req.resume();
        res.status(413).json({ error: "Image is too large." });
        reject(new Error("Request body exceeded the size limit."));
        return;
      }
      if (!settled) chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        resolve(null);
      }
    });
    req.on("error", (error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
  });
}

loadLocalEnvironment();

const server = http.createServer(async (req, res) => {
  res.status = function (code) {
    this.statusCode = code;
    return this;
  };
  res.json = function (body) {
    this.setHeader("Content-Type", "application/json; charset=utf-8");
    this.end(JSON.stringify(body));
    return this;
  };

  const pathname = new URL(req.url, "http://localhost").pathname;
  if (pathname === "/" || pathname === "/vision.html") {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return res.status(405).end("Method not allowed.");
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.end(fs.readFileSync(path.join(__dirname, "vision.html")));
  }
  if (pathname !== "/api/describe") return res.status(404).end("Not found.");

  try {
    req.body = await readJsonBody(req, res);
    if (!res.writableEnded) await describeScene(req, res);
  } catch (error) {
    if (!res.writableEnded) {
      console.error("Local request failed:", error.name);
      res.status(400).json({ error: "Could not read the request." });
    }
  }
});

const port = Number(process.env.PORT) || 8765;
const host = process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
server.listen(port, host, () => {
  console.log(`Vision app listening on ${host}:${port}`);
});
