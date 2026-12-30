# MIST.cash Documentation

Public protocol, circuit, contract, and `@mistcash/sdk` documentation built with Astro and Starlight, published at [docs.mist.cash](https://docs.mist.cash).

## Quick start

Requires Node.js 22+ (see `.nvmrc`).

```sh
npm ci
npm run dev        # local dev server with HMR
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run check` | Run Astro and TypeScript checks |
| `npm run copyrules` | Check prose against MIST copy rules (`scripts/copy-rules.mjs`) |
| `npm run samples` | Type-check the TypeScript samples against `@mistcash/sdk` (`scripts/check-samples.mjs`) |
| `npm test` | Test the scripts in `scripts/` |
| `npm run build` | Build static site to `dist/` |
| `npm run preview` | Preview built `dist/` locally |
| `npm run linkcheck` | Check internal links in built `dist/` |
| `npm run deployments` | Regenerate the STwo address books from a core checkout (`MIST_CORE`, default `../core`) |
| `npm run deployments:check` | Check the STwo address books against the same checkout |

## Layout

- `src/content/docs/architecture.mdx`, `how-it-works.mdx` — protocol overview
- `src/content/docs/circuits/` — circuit constraints, hashes, Merkle trees, public inputs, reserve messaging
- `src/content/docs/contracts/` — Chamber, Reserve, registrar, trees/roots, verifier, deployment
- `src/content/docs/sdk/` — `@mistcash/sdk` install, client, transfers, deposits, prover backends
- `src/content/docs/guides/` — how-to guides, such as the relay middleware
- `src/data/` — address books on the Deployments page. `stark-deployments.json` is generated, `groth16-deployments.json` holds the Groth16 deployments
- `scripts/copy-rules.mjs` — prose linter enforced by CI
