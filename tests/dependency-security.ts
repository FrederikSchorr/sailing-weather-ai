import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import express from "express";
import multer from "multer";

const projects = [".", "artifacts/mockup-sandbox"];
const minimums: Record<string, string> = {
  vite: "7.3.7",
  multer: "2.4.0",
  "proxy-addr": "2.0.8",
  "ip-address": "10.7.4",
  "source-map-js": "1.2.2",
  "postcss-selector-parser": "7.1.6",
};

function atLeast(actual: string, minimum: string) {
  const a = actual.split(".").map(Number);
  const b = minimum.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

for (const project of projects) {
  const manifestPath = resolve(project, "package.json");
  const require = createRequire(manifestPath);
  const lock = JSON.parse(readFileSync(resolve(project, "package-lock.json"), "utf8"));
  const found = new Set<string>();
  for (const [path, value] of Object.entries(lock.packages)) {
    const entry = value as { name?: string; version: string };
    const name = path.split("node_modules/").at(-1)!;
    if (minimums[name]) {
      assert.ok(atLeast(entry.version, minimums[name]), `${project}: ${path}@${entry.version}`);
      found.add(name);
    }
    if (name === "braces") {
      assert.equal(entry.name, "@dieub/braces-depth-guard");
      assert.equal(entry.version, "3.0.3-pn.3");
      found.add(name);
    }
  }
  for (const name of ["vite", "source-map-js", "braces"]) {
    assert.ok(found.has(name), `${project}: missing ${name}`);
  }
  if (project === ".") {
    for (const name of Object.keys(minimums)) assert.ok(found.has(name), `missing ${name}`);
  }
  assert.ok(atLeast(require("vite/package.json").version, minimums.vite));

  // A broken depth guard must not hang the test runner or exhaust its own stack.
  const worker = spawnSync(process.execPath, ["-e", `
    const assert = require("node:assert/strict");
    const load = require("node:module").createRequire(${JSON.stringify(manifestPath)});
    const loadGlobDependency = require("node:module").createRequire(load.resolve("micromatch"));
    const braces = loadGlobDependency("braces");
    const micromatch = load("micromatch");
    assert.equal(loadGlobDependency("braces/package.json").name, "@dieub/braces-depth-guard");
    assert.deepEqual(braces.expand("src/{client,server}/{a,b}.ts"), [
      "src/client/a.ts", "src/client/b.ts", "src/server/a.ts", "src/server/b.ts"
    ]);
    assert.deepEqual(braces.expand("{1..3}"), ["1", "2", "3"]);
    assert.equal(braces.compile("a/{b,c}/d"), "a/(b|c)/d");
    assert.equal(braces.stringify(braces.parse("a/{b,c}/d")), "a/{b,c}/d");
    assert.deepEqual(micromatch(["src/a.ts", "src/b.ts", "src/c.js"], "src/{a,b}.ts"),
      ["src/a.ts", "src/b.ts"]);
    const deep = "{".repeat(2000) + "a,b" + "}".repeat(2000);
    const parens = "(".repeat(2000) + "x" + ")".repeat(2000);
    for (const operation of [braces, braces.parse, braces.compile, braces.expand, braces.stringify]) {
      for (const input of [deep, parens]) {
        assert.throws(() => operation(input), /exceeds max depth/);
        assert.throws(() => operation(input, {maxDepth: Infinity}), /exceeds max depth/);
        assert.throws(() => operation(input, {maxDepth: 10000}), /exceeds max depth/);
      }
    }
    // Direct AST entry points must be guarded too, not just the parser.
    const deepAst = () => {
      let node = {type: "text", value: "x"};
      for (let i = 0; i < 2000; i++) node = {type: "brace", nodes: [node]};
      return {type: "root", nodes: [node]};
    };
    for (const operation of [braces.compile, braces.expand, braces.stringify]) {
      assert.throws(() => operation(deepAst()), /exceeds max depth/);
    }
  `], { timeout: 10000, encoding: "utf8" });
  assert.ifError(worker.error);
  assert.equal(worker.status, 0, `${project}: ${worker.stderr}`);
}

const require = createRequire(resolve("package.json"));
const proxyaddr = require("proxy-addr");
assert.equal(proxyaddr.compile("::ffff:10.0.0.0/8")("203.0.113.1"), false);
assert.equal(proxyaddr.compile("::/1")("203.0.113.1"), false);
assert.equal(proxyaddr.compile("::ffff:10.0.0.0/104")("10.1.2.3"), true);
assert.equal(proxyaddr.compile("10.0.0.0/8")("203.0.113.1"), false);

const { Address4, Address6 } = require("ip-address");
assert.equal(new Address4("0.0.0.1").isInSubnet(new Address6("::/0")), false);
assert.equal(Address6.isValid("!".repeat(1024 * 1024)), false);
// Zone identifiers are allowed and excluded from the address-length cap.
assert.equal(Address6.isValid("fe80::1%" + "a".repeat(65536) + "!"), true);

// Exercise the actual upload middleware after upgrading, without AI/network services.
const app = express();
app.post("/upload", multer({ limits: { fileSize: 1024 } }).single("photo"), (req, res) => {
  res.json({ name: req.file?.originalname, contents: req.file?.buffer.toString() });
});
app.use((err: Error & { code?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(400).json({ code: err.code });
});
const server = app.listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `http://127.0.0.1:${address.port}/upload`;
  const form = new FormData();
  form.set("photo", new Blob(["test image"], { type: "image/jpeg" }), "sky.jpg");
  const result = await fetch(url, { method: "POST", body: form });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { name: "sky.jpg", contents: "test image" });
  const oversized = new FormData();
  oversized.set("photo", new Blob(["x".repeat(2048)]), "large.jpg");
  const rejected = await fetch(url, { method: "POST", body: oversized });
  assert.equal(rejected.status, 400);
  assert.deepEqual(await rejected.json(), { code: "LIMIT_FILE_SIZE" });
} finally {
  await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
}
console.log("Dependency security regressions passed (both lockfiles, depth guards, glob compatibility, proxy trust, IP validation and uploads).");
