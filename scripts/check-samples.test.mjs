import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkSamples, extractSamples, toModules } from "./check-samples.mjs";

const page = (...blocks) => blocks.join("\n");
const ts = (code) => `\`\`\`ts\n${code}\n\`\`\``;
const errorsOf = (text) => checkSamples({ "page.mdx": text }).errors;

test("extracts only TypeScript fences, at their page line", () => {
  const text = page("Prose", ts("const a = 1;"), "```sh\nls\n```", ts("const b = 2;"));
  assert.deepEqual(extractSamples(text), [
    { line: 3, code: "const a = 1;" },
    { line: 9, code: "const b = 2;" },
  ]);
});

test("a sample without an import continues the sample before it", () => {
  const first = { line: 2, code: 'import { x } from "x";' };
  const second = { line: 6, code: "x();" };
  const [module, ...rest] = toModules([first, second], new Set());
  assert.equal(rest.length, 0);
  assert.equal(module.code.split("\n")[5], "x();");
});

const LOAD = 'import { loadStarkProver } from "@mistcash/sdk";\nconst prover = await loadStarkProver();';
const OWNER_KEY = "type OwnerKey = { owner: Hex; owner_secret: Hex };";

test("accepts samples that match the SDK", () => {
  const text = page(
    ts(LOAD),
    ts("const { owner }: { owner: string } = await prover.identity();"),
    ts('import { starkChamberAbi } from "@mistcash/sdk/abi";\nstarkChamberAbi.length;'),
    ts(OWNER_KEY),
    ts("type Output = Pick<Note, 'owner_commitment' | 'amount'>;"),
  );
  assert.deepEqual(errorsOf(text), []);
});

test("reports an unknown export, a wrong argument and an undeclared name at their page line", () => {
  assert.match(errorsOf(ts('import { nope } from "@mistcash/sdk";'))[0], /^page\.mdx:2 .*nope/);
  assert.match(errorsOf(ts('import "@mistcash/sdk/nope";\nimport { a } from "@mistcash/sdk/nope";\na;'))[0], /nope/);
  const continued = page(ts(LOAD), "Prose", ts("await prover.userLeaf(1, 2);"));
  assert.match(errorsOf(continued)[0], /^page\.mdx:7 .*'1'/);
  assert.match(errorsOf(ts('import "viem";\nleaf;'))[0], /^page\.mdx:3 .*leaf/);
});

test("reports a type excerpt that differs from the SDK type", () => {
  const differs = ["page.mdx:2 OwnerKey differs from the type @mistcash/sdk exports"];
  assert.deepEqual(errorsOf(ts("type OwnerKey = { owner: Hex };")), differs);
  assert.deepEqual(errorsOf(ts("type OwnerKey = { owner: Hex; owner_secret?: Hex };")), differs);
  assert.deepEqual(errorsOf(ts("interface OwnerKey { owner: Hex }")), differs);
  assert.notEqual(errorsOf(ts("type Unknown = { owner: Hex };")).length, 0);
});

/** Runs the command on a docs directory holding `pages`. */
function run(t, pages) {
  const dir = mkdtempSync(join(tmpdir(), "samples-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(pages)) writeFileSync(join(dir, name), text);
  return spawnSync(process.execPath, [join(import.meta.dirname, "check-samples.mjs"), dir], { encoding: "utf8" });
}

test("the command fails on a page with a broken sample", (t) => {
  const { status, stdout } = run(t, { "page.mdx": ts('import "viem";\nleaf;') });
  assert.match(stdout, /samples: 1 checked, 1 errors/);
  assert.notEqual(status, 0);
});

test("the command fails on a directory with no samples", (t) => {
  const { status, stdout } = run(t, {});
  assert.match(stdout, /samples: 0 checked, 0 errors/);
  assert.notEqual(status, 0);
});
