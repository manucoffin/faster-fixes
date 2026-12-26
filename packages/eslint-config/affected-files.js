/**
 * Which files a lint run has to read again, given what changed since the last
 * clean run.
 *
 * A type-aware rule reads the types a file imports, so a file's verdict can
 * change while its own text stays the same. The scope is therefore the changed
 * files plus every file that imports one of them, directly or through other
 * files. Whatever this module cannot reason about is answered with a full run.
 *
 * @typedef {{ key: string, hashes: Record<string, string> }} Snapshot
 * @typedef {{
 *   previous: Snapshot | null,
 *   current: Snapshot,
 *   importsByFile: Map<string, Iterable<string>>,
 *   ambientFiles: Set<string>,
 *   lintableFiles: Set<string>,
 * }} ScopeInput
 * @typedef {{ kind: "all", reason: string }
 *   | { kind: "none" }
 *   | { kind: "some", files: string[], changedCount: number }} LintScope
 */

// A command line this long is past what a full run costs, and close to what the
// operating system accepts.
const MAX_LISTED_FILES = 2000;

/**
 * The changed files and every file that reaches one of them through imports.
 *
 * @param {Iterable<string>} changedFiles
 * @param {Map<string, Iterable<string>>} importsByFile
 * @returns {Set<string>}
 */
export function collectAffectedFiles(changedFiles, importsByFile) {
  /** @type {Map<string, string[]>} */
  const importersByFile = new Map();
  for (const [importer, imported] of importsByFile) {
    for (const file of imported) {
      const importers = importersByFile.get(file);
      if (importers) importers.push(importer);
      else importersByFile.set(file, [importer]);
    }
  }

  const affected = new Set(changedFiles);
  const pending = [...affected];
  while (pending.length > 0) {
    const file = pending.pop();
    for (const importer of importersByFile.get(file) ?? []) {
      if (affected.has(importer)) continue;
      affected.add(importer);
      pending.push(importer);
    }
  }
  return affected;
}

/**
 * @param {ScopeInput} input
 * @returns {LintScope}
 */
export function decideLintScope({
  previous,
  current,
  importsByFile,
  ambientFiles,
  lintableFiles,
}) {
  if (!previous) return { kind: "all", reason: "no earlier clean run" };
  if (previous.key !== current.key) {
    return {
      kind: "all",
      reason: "the lint rules, the TypeScript settings or a dependency changed",
    };
  }

  // A removed file breaks its importers, and a test file whose subject is gone
  // breaks `local/test-file-placement`: neither shows up as a changed file.
  const removed = Object.keys(previous.hashes).find(
    (file) => !(file in current.hashes),
  );
  if (removed) return { kind: "all", reason: `${removed} was removed` };

  const changed = Object.keys(current.hashes).filter(
    (file) => previous.hashes[file] !== current.hashes[file],
  );
  if (changed.length === 0) return { kind: "none" };

  // Global declarations reach files that never import them.
  const ambient = changed.find((file) => ambientFiles.has(file));
  if (ambient) {
    return { kind: "all", reason: `${ambient} declares global types` };
  }

  const files = [...collectAffectedFiles(changed, importsByFile)]
    .filter((file) => lintableFiles.has(file))
    .sort();
  if (files.length > MAX_LISTED_FILES) {
    return { kind: "all", reason: `${files.length} files are affected` };
  }
  return { kind: "some", files, changedCount: changed.length };
}
