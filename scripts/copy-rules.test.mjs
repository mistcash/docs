import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findViolations } from "./copy-rules.mjs";

const SCRIPT = fileURLToPath(new URL("./copy-rules.mjs", import.meta.url));
const ids = (source) => findViolations(source).map((v) => `${v.line}:${v.rule}`);

test("each rule reports its line", () => {
  const lines = [
    ["never say testing", "test"],
    ["on mainnet", "mainnet"],
    ["send tokens", "token"],
    ["on Sepolia", "chain-name"],
    ["a dash — here", "em-dash"],
    ["go → there", "arrow-glyph"],
    ["an anonymous payment", "privacy-hype"],
    ["seamless payments", "hype"],
    ["done 🎉", "emoji"],
  ];
  assert.deepEqual(ids(lines.map(([text]) => text).join("\n")), lines.map(([, rule], i) => `${i + 1}:${rule}`));
});

test("code and imports are not prose", () => {
  assert.deepEqual(ids("```ts\nconst token = 1;\n```\nthe `token` field\nimport token from './token';"), []);
  assert.deepEqual(ids("```ts\ntoken\n```\ntoken"), ["4:token"], "prose after a fence is checked");
});

test("the command fails on a violation, on no pages, and from a path with a space", () => {
  const dir = mkdtempSync(join(tmpdir(), "copy rules "));
  const script = join(dir, "copy-rules.mjs");
  cpSync(SCRIPT, script);
  const run = (file, root) => spawnSync(process.execPath, [file, root], { encoding: "utf8" });
  const pages = join(dir, "pages");
  mkdirSync(pages);
  assert.equal(run(SCRIPT, pages).status, 1);
  writeFileSync(join(pages, "a.mdx"), "A clean page.\n");
  assert.equal(run(SCRIPT, pages).status, 0);
  writeFileSync(join(pages, "b.md"), "A token.\n");
  assert.equal(run(SCRIPT, pages).status, 1);
  assert.equal(run(script, pages).status, 1);
});
