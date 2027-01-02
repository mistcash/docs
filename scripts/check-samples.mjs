// Type-checks every TypeScript sample in the docs against the `@mistcash/sdk`
// commit and the `viem` version in package.json. The SDK is installed from its
// GitHub source, so samples are checked against that source.
//
//   node scripts/check-samples.mjs [docs directory]
//
// A sample is checked as one of:
//   module   it has an import. It stands alone, together with any sample after
//            it on the page that has none, because those continue the same file.
//   excerpt  only interface and type declarations. Each must be identical to
//            the type the SDK exports under that name.
// Errors are reported at their line in the page.
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";

const ROOT = dirname(import.meta.dirname);
const DOCS = join(ROOT, "src/content/docs");
const SDK = "@mistcash/sdk";
const SDK_DIR = join(ROOT, "node_modules", SDK);
/** The source of each SDK entry point that has types. */
const SDK_SOURCES = { ".": "src/stark/index.ts", "./abi": "src/stark/abi.generated.ts" };

/** The `ts` fences of a page: their code and the page line it starts on. */
export function extractSamples(text) {
  const samples = [];
  let open = null;
  text.split("\n").forEach((line, i) => {
    const fence = /^\s*(`{3,})\s*(\w*)/.exec(line);
    if (!open) {
      if (fence) open = { fence: fence[1], lang: fence[2], line: i + 2, code: [] };
    } else if (line.trim() === open.fence) {
      if (["ts", "tsx", "typescript"].includes(open.lang)) {
        samples.push({ line: open.line, code: open.code.join("\n") });
      }
      open = null;
    } else {
      open.code.push(line);
    }
  });
  return samples;
}

const parse = (code) => ts.createSourceFile("sample.ts", code, ts.ScriptTarget.ES2022, true);

/** Names a source refers to in type positions. */
function typeNames(source) {
  const names = new Set();
  const visit = (node) => {
    if (ts.isTypeReferenceNode(node) && ts.isIdentifier(node.typeName)) names.add(node.typeName.text);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

const isTypeDeclaration = (node) => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node);

/** Groups a page's samples into the modules to compile. Lines match the page. */
export function toModules(samples, sdkExports, viemExports = new Set()) {
  const modules = [];
  let current = null;
  for (const { line, code } of samples) {
    const source = parse(code);
    const { statements } = source;
    if (statements.length > 0 && statements.every(isTypeDeclaration)) {
      const own = statements.map((s) => s.name.text);
      const names = [...typeNames(source)].filter((n) => !own.includes(n));
      const used = names.filter((n) => sdkExports.has(n));
      const fromViem = names.filter((n) => !sdkExports.has(n) && viemExports.has(n));
      // One line after the excerpt, so every error above it keeps its page line.
      const check = [
        `import type { ${used.join(", ")} } from "${SDK}";`,
        `import type { ${fromViem.join(", ")} } from "viem";`,
        `import type * as Sdk from "${SDK}";`,
        "type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;",
        ...own.map((n) => `const same${n}: Same<${n}, Sdk.${n}> = true;`),
      ].join(" ");
      modules.push({ line, code: "\n".repeat(line - 1) + code + "\n" + check, excerpt: own });
    } else if (statements.some(ts.isImportDeclaration) || !current) {
      current = { line, code: "\n".repeat(line - 1) + code };
      modules.push(current);
    } else {
      current.code += "\n".repeat(line - current.code.split("\n").length) + code;
    }
  }
  return modules.map((m) => ({ ...m, code: `${m.code}\nexport {};\n` }));
}

/** Resolves the SDK's entry points to their source. Fails if the SDK exports no such entry point. */
function sdkPaths() {
  const file = join(SDK_DIR, "package.json");
  if (!existsSync(file)) throw new Error(`Cannot resolve ${SDK}. Run npm ci.`);
  const { exports } = JSON.parse(readFileSync(file, "utf8"));
  return Object.fromEntries(
    Object.entries(SDK_SOURCES).map(([entry, source]) => {
      const path = join(SDK_DIR, source);
      if (!exports[entry] || !existsSync(path)) throw new Error(`${SDK} has no entry point ${entry} at ${source}`);
      return [SDK + entry.slice(1), [path]];
    }),
  );
}

const OPTIONS = {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  resolveJsonModule: true,
  paths: sdkPaths(),
  types: ["node"],
  typeRoots: [join(ROOT, "node_modules/@types")],
};

/** Compiles sources held in memory, given as a map from absolute path to code. */
function compile(sources) {
  const host = ts.createCompilerHost(OPTIONS);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (f) => sources.has(f) || fileExists(f);
  host.readFile = (f) => sources.get(f) ?? readFile(f);
  host.getSourceFile = (f, version, ...rest) =>
    sources.has(f) ? ts.createSourceFile(f, sources.get(f), version, true) : getSourceFile(f, version, ...rest);
  return ts.createProgram([...sources.keys()], OPTIONS, host);
}

/** Every name `module` exports. */
function readExports(module) {
  const file = join(ROOT, ".samples/exports.ts");
  const program = compile(new Map([[file, `import * as all from "${module}"; export { all };`]]));
  const checker = program.getTypeChecker();
  const specifier = program.getSourceFile(file).statements[0].moduleSpecifier;
  const symbol = checker.getSymbolAtLocation(specifier);
  if (!symbol) throw new Error(`Cannot resolve ${module}. Run npm ci.`);
  return new Set(checker.getExportsOfModule(symbol).map((s) => s.name));
}

/** Checks `{ page: text }` and returns the sample count and the errors. */
export function checkSamples(pages) {
  const sdkExports = readExports(SDK);
  const viemExports = readExports("viem");
  const sources = new Map();
  const origin = new Map();
  let count = 0;
  for (const [page, text] of Object.entries(pages)) {
    const samples = extractSamples(text);
    count += samples.length;
    for (const module of toModules(samples, sdkExports, viemExports)) {
      const file = join(ROOT, ".samples", `${page.replace(/\W/g, "_")}_${module.line}.ts`);
      sources.set(file, module.code);
      origin.set(file, { page, ...module });
    }
  }

  const errors = ts.getPreEmitDiagnostics(compile(sources)).map((d) => {
    const from = d.file && origin.get(d.file.fileName);
    const message = ts.flattenDiagnosticMessageText(d.messageText, "\n  ");
    if (!from) return message;
    const at = d.file.text.slice(d.start, d.start + d.length);
    const name = from.excerpt?.find((n) => at === `same${n}`);
    if (name) return `${from.page}:${from.line} ${name} differs from the type ${SDK} exports`;
    return `${from.page}:${d.file.getLineAndCharacterOfPosition(d.start).line + 1} ${message}`;
  });
  return { count, errors };
}

function main() {
  const docs = resolve(process.argv[2] ?? DOCS);
  const pages = Object.fromEntries(
    readdirSync(docs, { recursive: true })
      .filter((f) => /\.mdx?$/.test(f))
      .sort()
      .map((f) => [relative(ROOT, join(docs, f)), readFileSync(join(docs, f), "utf8")]),
  );
  const { count, errors } = checkSamples(pages);
  for (const error of errors) console.error(error);
  console.log(`samples: ${count} checked, ${errors.length} errors`);
  if (count === 0 || errors.length > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.filename === realpathSync(process.argv[1])) main();
