import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { cleanData, dashboard } from "./data.js";
const data = cleanData(
  JSON.parse(
    await readFile(new URL("./service-usage.json", import.meta.url), "utf8"),
  ),
);
const assets = {
  "/": ["public/index.html", "text/html"],
  "/app.js": ["public/app.js", "text/javascript"],
  "/style.css": ["public/style.css", "text/css"],
};
export async function handleRequest(req, res) {
  const url = new URL(req.url, "http://localhost");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") {
    res.writeHead(405);
    return res.end("Method not allowed");
  }
  if (url.pathname === "/api/dashboard") {
    const filters = Object.fromEntries(url.searchParams);
    const validDate = (v) =>
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v;
    if (
      ["start", "end"].some((k) => filters[k] && !validDate(filters[k])) ||
      (filters.start && filters.end && filters.start > filters.end)
    ) {
      res.writeHead(400, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          error: "Use valid dates and a start date before the end date.",
        }),
      );
    }
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    return res.end(JSON.stringify(dashboard(data, filters)));
  }
  if (!assets[url.pathname]) {
    res.writeHead(404);
    return res.end("Not found");
  }
  try {
    const [path, type] = assets[url.pathname];
    const body = await readFile(new URL(path, import.meta.url));
    res.writeHead(200, { "Content-Type": type + "; charset=utf-8" });
    res.end(body);
  } catch {
    res.writeHead(500);
    res.end("Unable to load page");
  }
}
export const server = http.createServer(handleRequest);
export default server;
if (!process.env.VERCEL && process.argv[1] === fileURLToPath(import.meta.url))
  server.listen(Number(process.env.PORT) || 3000, "127.0.0.1", () =>
    console.log("Service Pulse ? http://localhost:3000"),
  );
