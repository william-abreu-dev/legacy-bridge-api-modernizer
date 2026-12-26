import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.cwd(), "pages-dist");
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

fs.copyFileSync(
  path.resolve(process.cwd(), "demo/index.html"),
  path.join(distDir, "index.html")
);

fs.writeFileSync(path.join(distDir, ".nojekyll"), "", "utf8");
console.log("GitHub Pages bundle generated at pages-dist/index.html");
