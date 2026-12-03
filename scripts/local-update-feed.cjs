const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const directory = path.resolve(process.argv[2]);
const port = Number(process.argv[3] || 8765);
http.createServer((request, response) => {
  const name = path.basename(decodeURIComponent(new URL(request.url, `http://127.0.0.1:${port}`).pathname));
  if (name !== "latest.json" && !name.endsWith("_x64-setup.exe")) {
    response.writeHead(404).end();
    return;
  }
  const file = path.join(directory, name);
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { response.writeHead(404).end(); return; }
    response.writeHead(200, {
      "Content-Type": name.endsWith(".json") ? "application/json" : "application/octet-stream",
      "Content-Length": stat.size,
    });
    fs.createReadStream(file).pipe(response);
  });
}).listen(port, "127.0.0.1");
