#!/usr/bin/env node
// Generates src/data/stark-deployments.json, the STwo address books the site
// renders, from the books core publishes in deployments/stark/<chainId>.json.
// Usage: npm run deployments          (regenerate)
//        npm run deployments:check    (exit 1 if the committed file is stale)
// Set MIST_CORE to the core checkout (default: ../core).

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BOOKS = join(resolve(ROOT, process.env.MIST_CORE ?? "../core"), "deployments/stark");
const OUT = join(ROOT, "src/data/stark-deployments.json");

const CONTRACTS = [
  "chamber", "verifier", "registrar", "reserve", "token", "defaultReserve",
  "feeVault", "usdc", "usdt", "weth", "chamberImplementation",
];
const MODULES = ["StwoPcsModule", "StwoFriModule", "SpendAirModule"];

/** One book in a fixed key order. A missing or malformed value fails generation. */
function normalize(file, raw) {
  const address = (value, field) => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(value ?? "")) throw new Error(`${file}: ${field} is not an address`);
    return value;
  };
  const { name, configId } = raw.profile ?? {};
  if (typeof name !== "string" || !/^0x[0-9a-f]{64}$/.test(configId ?? "")) throw new Error(`${file}: profile is invalid`);
  return {
    ...Object.fromEntries(CONTRACTS.map((k) => [k, address(raw[k], k)])),
    profile: { name, configId },
    verifierModules: Object.fromEntries(
      MODULES.map((k) => [k, address(raw.verifierModules?.[k], `verifierModules.${k}`)]),
    ),
    libraries: { ReserveDeployer: address(raw.libraries?.ReserveDeployer, "libraries.ReserveDeployer") },
  };
}

const files = (existsSync(BOOKS) ? readdirSync(BOOKS) : []).filter((f) => /^\d+\.json$/.test(f));
if (files.length === 0) {
  console.error(`No STwo address books in ${BOOKS}. Set MIST_CORE to the core checkout.`);
  process.exit(1);
}
const books = Object.fromEntries(
  files
    .sort((a, b) => parseInt(a) - parseInt(b))
    .map((f) => [f.slice(0, -5), normalize(f, JSON.parse(readFileSync(join(BOOKS, f), "utf8")))]),
);
const text = JSON.stringify(books, null, 2) + "\n";
const rel = relative(ROOT, OUT);
const chains = Object.keys(books).join(", ");

if (!process.argv.includes("--check")) {
  writeFileSync(OUT, text);
  console.log(`Wrote ${rel} (chains: ${chains}).`);
} else if ((existsSync(OUT) ? readFileSync(OUT, "utf8") : "") === text) {
  console.log(`Deployments match core (chains: ${chains}).`);
} else {
  console.error(`${rel} is stale against core. Run \`npm run deployments\` and review the diff.`);
  process.exit(1);
}
