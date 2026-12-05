#!/usr/bin/env node
// scripts/sync-deployments.mjs — generate src/data/deployments.json from
// core's published address books.
// Usage: npm run deployments          (regenerate)
//        npm run deployments:check    (exit 1 if the committed file is stale)
// Source: $MIST_CORE/deployments/<chainId>.json (default: ../core).

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = resolve(ROOT, process.env.MIST_CORE ?? "../core");
const DIR = join(CORE, "deployments");
const OUT = join(ROOT, "src/data/deployments.json");
const CHECK = process.argv.includes("--check");

const CONTRACTS = ["chamber", "verifier", "registrar", "reserve", "token", "defaultReserve", "feeVault", "usdc", "usdt", "weth"];
const LIBRARIES = ["Poseidon2", "ReserveDeployer"];

/** One book in a fixed key order; a missing or malformed address fails generation. */
function normalize(file, raw) {
  const address = (value, field) => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(value ?? "")) throw new Error(`${file}: ${field} is not an address`);
    return value;
  };
  const book = Object.fromEntries(CONTRACTS.map((k) => [k, address(raw[k], k)]));
  book.libraries = Object.fromEntries(LIBRARIES.map((k) => [k, address(raw.libraries?.[k], `libraries.${k}`)]));
  return book;
}

if (!existsSync(DIR)) {
  console.error(`core deployments not found at ${DIR}`);
  console.error("Set MIST_CORE to the core checkout, or run from the superrepo layout.");
  process.exit(1);
}
const books = Object.fromEntries(
  readdirSync(DIR)
    .filter((f) => /^\d+\.json$/.test(f))
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map((f) => [f.slice(0, -5), normalize(f, JSON.parse(readFileSync(join(DIR, f), "utf8")))]),
);
const text = JSON.stringify(books, null, 2) + "\n";
const rel = relative(ROOT, OUT);
const chains = Object.keys(books).join(", ") || "none";

if (!CHECK) {
  writeFileSync(OUT, text);
  console.log(`Wrote ${rel} (chains: ${chains}).`);
} else if ((existsSync(OUT) ? readFileSync(OUT, "utf8") : "") === text) {
  console.log(`Deployments match core (chains: ${chains}).`);
} else {
  console.error(`${rel} is stale against core. Run \`npm run deployments\` and review the diff.`);
  process.exit(1);
}
