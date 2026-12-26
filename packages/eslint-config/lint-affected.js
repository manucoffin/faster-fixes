#!/usr/bin/env node
/**
 * `eslint --max-warnings 0 .` for the workspace it is run from, without reading
 * again what cannot have changed since the last clean run.
 *
 * ESLint's own `--cache` is keyed on each file's text alone, which is wrong for
 * the type-aware rules: an unchanged file can start failing because a type it
 * imports changed. This script keeps the import graph instead, built with the
 * TypeScript compiler's own import scanner and module resolver, and lints the
 * changed files plus every file that depends on one. See `affected-files.js`
 * for the cases answered with a full run.
 *
 * `--all` forces a full run. So does `CI`, where this script then does nothing
 * but start ESLint: the pipeline never depends on the logic below.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import ts from "typescript";

import { decideLintScope } from "./affected-files.js";
import { CODE_FILE, readImportGraph } from "./import-graph.js";

// Bump to discard every recorded run after a change to what a snapshot means.
const STATE_VERSION = 1;
const SKIPPED_DIRECTORIES = new Set([
  "node_modules",
  ".next",
  ".turbo",
  ".git",
]);

const workspaceDir = process.cwd();
const configDir = import.meta.dirname;
const repoRoot = path.resolve(configDir, "../..");
const statePath = path.join(
  workspaceDir,
  "node_modules/.cache/lint-affected/state.json",
);

/** @param {string} file */
const fromRepoRoot = (file) => path.relative(repoRoot, file);

/**
 * @param {string} dir
 * @param {(name: string) => boolean} isWanted
 * @param {string[]} found
 */
function listFiles(dir, isWanted, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name))
        listFiles(full, isWanted, found);
    } else if (entry.isFile() && isWanted(entry.name)) {
      found.push(full);
    }
  }
  return found;
}

/** @param {string[]} targets */
function runEslint(targets) {
  const require = createRequire(path.join(workspaceDir, "package.json"));
  const eslintDir = path.dirname(require.resolve("eslint/package.json"));
  const passedThrough = process.argv.slice(2).filter((arg) => arg !== "--all");
  const { status } = spawnSync(
    process.execPath,
    [
      path.join(eslintDir, "bin/eslint.js"),
      "--max-warnings",
      "0",
      ...passedThrough,
      ...targets,
    ],
    { cwd: workspaceDir, stdio: "inherit" },
  );
  return status ?? 1;
}

/**
 * Everything outside the linted files that decides a verdict: the rules, the
 * compiler settings, the installed packages, the declared environment.
 *
 * @param {ts.ParsedCommandLine} tsConfig
 */
function readKey(tsConfig) {
  const inputs = [
    path.join(repoRoot, "pnpm-lock.yaml"),
    path.join(repoRoot, "turbo.json"),
    path.join(workspaceDir, "turbo.json"),
    path.join(workspaceDir, "package.json"),
    // The rules and this script, without what cannot change a verdict.
    ...listFiles(configDir, (name) => !/\.(?:md|test\.js)$/.test(name)),
  ].sort();

  const hash = createHash("sha1");
  hash.update(`${STATE_VERSION} node ${process.versions.node.split(".")[0]}\n`);
  hash.update(JSON.stringify([tsConfig.options, tsConfig.raw]));
  for (const file of inputs) {
    hash.update(`\n${fromRepoRoot(file)}\n`);
    if (fs.existsSync(file)) hash.update(fs.readFileSync(file));
  }
  return hash.digest("hex");
}

function readPreviousSnapshot() {
  try {
    return JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return null;
  }
}

/** @param {import("./affected-files.js").Snapshot} snapshot */
function writeSnapshot(snapshot) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  // Two runs can end together: each writes a whole file, then swaps it in.
  const temporaryPath = `${statePath}.${process.pid}`;
  fs.writeFileSync(temporaryPath, JSON.stringify(snapshot));
  fs.renameSync(temporaryPath, statePath);
}

function main() {
  if (process.env.CI) return runEslint(["."]);

  const tsConfig = ts.getParsedCommandLineOfConfigFile(
    path.join(workspaceDir, "tsconfig.json"),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  if (!tsConfig) return runEslint(["."]);

  // Read before ESLint starts: a file edited during the run then counts as
  // changed next time.
  const lintable = listFiles(workspaceDir, (name) => CODE_FILE.test(name));
  const nodes = readImportGraph(
    [...lintable, ...tsConfig.fileNames],
    tsConfig.options,
    workspaceDir,
  );
  const current = {
    key: readKey(tsConfig),
    hashes: Object.fromEntries(
      [...nodes].map(([file, node]) => [fromRepoRoot(file), node.hash]),
    ),
  };

  const scope = process.argv.includes("--all")
    ? { kind: "all", reason: "--all" }
    : decideLintScope({
        previous: readPreviousSnapshot(),
        current,
        importsByFile: new Map(
          [...nodes].map(([file, node]) => [
            fromRepoRoot(file),
            node.imports.map(fromRepoRoot),
          ]),
        ),
        ambientFiles: new Set(
          [...nodes]
            .filter(([, node]) => node.isAmbient)
            .map(([file]) => fromRepoRoot(file)),
        ),
        lintableFiles: new Set(lintable.map(fromRepoRoot)),
      });

  if (scope.kind === "none") {
    console.info("lint-affected: no file changed since the last clean run.");
    return 0;
  }

  let status;
  if (scope.kind === "all") {
    console.info(`lint-affected: linting every file (${scope.reason}).`);
    status = runEslint(["."]);
  } else if (scope.files.length === 0) {
    console.info(
      `lint-affected: ${scope.changedCount} changed, none that this workspace lints.`,
    );
    status = 0;
  } else {
    console.info(
      `lint-affected: ${scope.changedCount} changed, linting ${scope.files.length} of ${lintable.length} files with those that depend on them.`,
    );
    status = runEslint([
      "--no-warn-ignored",
      ...scope.files.map((file) =>
        path.relative(workspaceDir, path.join(repoRoot, file)),
      ),
    ]);
  }

  // Only a clean run moves the reference point: after a failure, the next run
  // reads the same files again.
  if (status === 0) writeSnapshot(current);
  return status;
}

process.exit(main());
