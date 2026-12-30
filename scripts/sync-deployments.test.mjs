import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./sync-deployments.mjs", import.meta.url));
const COMMITTED = JSON.parse(readFileSync(new URL("../src/data/stark-deployments.json", import.meta.url), "utf8"));
const [CHAIN] = Object.keys(COMMITTED);

/** Run `--check` against a core checkout that publishes `books`. */
function check(books) {
  const core = mkdtempSync(join(tmpdir(), "core-"));
  mkdirSync(join(core, "deployments"));
  if (books) mkdirSync(join(core, "deployments/stark"));
  for (const [chainId, book] of Object.entries(books ?? {})) {
    writeFileSync(join(core, `deployments/stark/${chainId}.json`), JSON.stringify(book));
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, "--check"], {
    encoding: "utf8",
    env: { ...process.env, MIST_CORE: core },
  });
  return { status, output: stdout + stderr };
}

test("the committed books match a core that publishes the same ones", () => {
  // Field order and extra fields in core's files do not matter.
  const reordered = Object.fromEntries(Object.entries({ ...COMMITTED[CHAIN], deployBlock: 1 }).reverse());
  assert.equal(check({ [CHAIN]: reordered }).status, 0);
});

test("a changed address is reported as stale", () => {
  const { status, output } = check({ [CHAIN]: { ...COMMITTED[CHAIN], chamber: `0x${"1".repeat(40)}` } });
  assert.equal(status, 1);
  assert.match(output, /stale/);
});

test("a malformed book fails", () => {
  for (const [field, value] of [
    ["chamber", "0x12"],
    ["libraries", {}],
    ["verifierModules", {}],
    ["profile", { name: "P100", configId: "0x12" }],
  ]) {
    const { status, output } = check({ [CHAIN]: { ...COMMITTED[CHAIN], [field]: value } });
    assert.equal(status, 1);
    assert.match(output, new RegExp(field));
  }
});

test("a core without STwo books fails", () => {
  for (const books of [null, {}]) {
    const { status, output } = check(books);
    assert.equal(status, 1);
    assert.match(output, /No STwo address books/);
  }
});
