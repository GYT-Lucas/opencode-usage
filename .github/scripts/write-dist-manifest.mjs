// Writes dist/package.json so a local-directory plugin entry
// (`"plugins": [".../dist"]`) discovers every part the published package
// exposes through `exports`: server (`.`), TUI (`./tui`), RPC (`./rpc`) and
// the Desktop GUI manifest (`./gui-experimental`). Without it OpenCode falls
// back to file names at the directory root and never finds `plugin.toml`,
// which lives in `gui-experimental/`, so the Desktop GUI part never loads.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const manifest = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));

const distManifest = {
  name: manifest.name,
  version: manifest.version,
  type: "module",
  exports: {
    ".": "./index.js",
    "./tui": "./tui.js",
    "./rpc": "./rpc.js",
    "./gui-experimental": "./gui-experimental/plugin.toml",
  },
};

writeFileSync(
  path.join(rootDir, "dist", "package.json"),
  JSON.stringify(distManifest, null, 2) + "\n",
);
