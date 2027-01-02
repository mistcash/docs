# MIST.cash Documentation

Public protocol, circuit, contract and `@mistcash/sdk` documentation built with Astro and Starlight, published at [docs.mist.cash](https://docs.mist.cash).

## Quick start

Requires Node.js 22.23.4 or later (see `.nvmrc`).

```sh
npm ci
npm run dev        # local dev server with HMR
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run check` | Run Astro and TypeScript checks |
| `npm run copyrules` | Check prose against MIST copy rules (`scripts/copy-rules.mjs`) |
| `npm run samples` | Type-check the TypeScript samples against the `@mistcash/sdk` source at the commit pinned in `package.json` (`scripts/check-samples.mjs`) |
| `npm test` | Test the scripts in `scripts/` |
| `npm run build` | Build static site to `dist/` |
| `npm run preview` | Preview built `dist/` locally |
| `npm run linkcheck` | Check internal links in built `dist/` |
| `npm run deployments` | Regenerate the address books from a core checkout (`MIST_CORE`, default `../core`) |
| `npm run deployments:check` | Check the address books against the same checkout |

## Layout

- `src/content/docs/architecture.mdx`, `how-it-works.mdx` — protocol overview
- `src/content/docs/circuits/` — the spend statement, public inputs, hashes, Merkle trees, Reserve messaging, the STARK proof
- `src/content/docs/contracts/` — Chamber, Reserve, registrar, helpers, trees and roots, verifier, deployment
- `src/content/docs/sdk/` — `@mistcash/sdk` install, quick start, local devnet, notes, deposits, transfers, Reserve administration, errors
- `src/content/docs/guides/` — how-to guides, such as the relay middleware
- `src/data/stark-deployments.json` — generated address books on the Deployments page
- `scripts/copy-rules.mjs` — prose linter enforced by CI

To move the samples to another SDK commit, change the `@mistcash/sdk` URL in `package.json`, run `npm install` and `npm run samples`, and fix the pages it names.

A page that moves or goes away gets an entry in `redirects` in `astro.config.mjs`.
