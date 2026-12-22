#!/usr/bin/env node
// scripts/sync-deployments.mjs — generate the site's address books from
// core's published ones.
// Usage: npm run deployments          (regenerate)
//        npm run deployments:check    (exit 1 if the committed file is stale)
// Source: $MIST_CORE/deployments/stark/<chainId>.json (default: ../core), written to
// src/data/stark-deployments.json. With --legacy, the Groth16 books in
// $MIST_CORE/deployments/<chainId>.json are written to src/data/deployments.json.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = resolve(ROOT, process.env.MIST_CORE ?? "../core");
const DIR = join(CORE, "deployments");
const OUT = join(ROOT, "src/data/deployments.json");
const CHECK = process.argv.includes("--check");
const STARK_DIR = join(DIR, "stark");
const STARK_OUT = join(ROOT, "src/data/stark-deployments.json");
const STARK = !process.argv.includes("--legacy") && existsSync(STARK_DIR);

const CONTRACTS = ["chamber", "verifier", "registrar", "reserve", "token", "defaultReserve", "feeVault", "usdc", "usdt", "weth"];
const LIBRARIES = ["Poseidon2", "ReserveDeployer"];

const MODULES = ["StwoPcsModule", "StwoFriModule", "SpendAirModule"];

const addressOf = (file) => (value, field) => {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value ?? "")) throw new Error(`${file}: ${field} is not an address`);
  return value;
};

/** One book in a fixed key order; a missing or malformed address fails generation. */
function normalize(file, raw) {
  const address = addressOf(file);
  const book = Object.fromEntries(CONTRACTS.map((k) => [k, address(raw[k], k)]));
  book.libraries = Object.fromEntries(LIBRARIES.map((k) => [k, address(raw.libraries?.[k], `libraries.${k}`)]));
  return book;
}

/** One STwo book: the contracts, the verifier's profile and modules, and the library. */
function normalizeStark(file, raw) {
  const address = addressOf(file);
  const book = Object.fromEntries([...CONTRACTS, "chamberImplementation"].map((k) => [k, address(raw[k], k)]));
  const { name, configId } = raw.profile ?? {};
  if (typeof name !== "string" || !/^0x[0-9a-f]{64}$/.test(configId ?? "")) throw new Error(`${file}: profile is invalid`);
  book.profile = { name, configId };
  book.verifierModules = Object.fromEntries(
    MODULES.map((k) => [k, address(raw.verifierModules?.[k], `verifierModules.${k}`)]),
  );
  book.libraries = { ReserveDeployer: address(raw.libraries?.ReserveDeployer, "libraries.ReserveDeployer") };
  return book;
}

if (!existsSync(DIR)) {
  console.error(`core deployments not found at ${DIR}`);
  console.error("Set MIST_CORE to the core checkout, or run from the superrepo layout.");
  process.exit(1);
}
const from = STARK ? STARK_DIR : DIR;
const books = Object.fromEntries(
  readdirSync(from)
    .filter((f) => /^\d+\.json$/.test(f))
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map((f) => [f.slice(0, -5), (STARK ? normalizeStark : normalize)(f, JSON.parse(readFileSync(join(from, f), "utf8")))]),
);
const text = JSON.stringify(books, null, 2) + "\n";
const out = STARK ? STARK_OUT : OUT;
const rel = relative(ROOT, out);
const chains = Object.keys(books).join(", ") || "none";

if (!CHECK) {
  writeFileSync(out, text);
  console.log(`Wrote ${rel} (chains: ${chains}).`);
} else if ((existsSync(out) ? readFileSync(out, "utf8") : "") === text) {
  console.log(`Deployments match core (chains: ${chains}).`);
} else {
  console.error(`${rel} is stale against core. Run \`npm run deployments\` and review the diff.`);
  process.exit(1);
}
