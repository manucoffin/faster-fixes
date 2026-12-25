// Writes the changeset a dependency update owes: one patch per published
// package whose shipped dependencies changed since the base branch.
//
// Built for Dependabot pull requests, which cannot write a changeset
// themselves: without one the bump merges, the Version Packages pull request
// never mentions it, and the new version of the dependency never reaches npm.
// `.github/workflows/dependabot-changeset.yml` runs it with a write token, so
// it must stay free of dependencies: nothing is installed before it runs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const USAGE =
  "Usage: node scripts/dependency-changeset.mjs <base-ref> [--write]";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCKFILE = "pnpm-lock.yaml";
const CHANGESET_DIR = ".changeset";

// The dependency groups a consumer of the package installs.
const SHIPPED_GROUPS = ["dependencies", "optionalDependencies"];

// Dev dependencies a build inlines into the published files, so their version
// ships too: the `alwaysBundle` entries of the package's tsdown.config.ts.
const BUNDLED_DEV_DEPENDENCIES = {
  "packages/widget": ["mdast-util-from-markdown"],
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function git(...args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });
}

function unquote(text) {
  return /^(['"]).*\1$/.test(text) ? text.slice(1, -1) : text;
}

// Reads the `importers` section only, by indentation: project at 2 spaces,
// dependency group at 4, dependency at 6, its `specifier` and `version` at 8.
// That is enough for this script and spares it a YAML parser to install.
// pnpm 12 writes two YAML documents, the first one pinning pnpm itself: both
// have an `importers` section, so a project met twice keeps what each holds.
export function readImporters(lockfile) {
  const importers = {};
  let inImporters = false;
  let project;
  let group;
  let dependency;

  const readKey = (text) => unquote(text.slice(0, text.lastIndexOf(":")));

  for (const line of lockfile.split("\n")) {
    if (/^\S/.test(line)) {
      inImporters = line.trimEnd() === "importers:";
      continue;
    }
    if (!inImporters || line.trim() === "") continue;

    const indent = line.search(/\S/);
    const text = line.trim();
    if (indent === 2) {
      project = importers[readKey(text)] ??= {};
    } else if (indent === 4) {
      group = project[readKey(text)] ??= {};
    } else if (indent === 6) {
      dependency = group[readKey(text)] ??= {};
    } else if (indent === 8) {
      const separator = text.indexOf(": ");
      dependency[text.slice(0, separator)] = unquote(text.slice(separator + 2));
    }
  }
  return importers;
}

// `1.2.3(react@19.3.0)` and `1.2.3(react@19.3.1)` are the same version of the
// dependency: the suffix names the peers it was resolved against.
function withoutPeers(version) {
  return version.split("(")[0];
}

function listShipped(importer, projectPath) {
  const shipped = {};
  for (const group of SHIPPED_GROUPS) {
    Object.assign(shipped, importer[group]);
  }
  for (const name of BUNDLED_DEV_DEPENDENCIES[projectPath] ?? []) {
    const entry = importer.devDependencies?.[name];
    if (entry) shipped[name] = entry;
  }
  return shipped;
}

// A dependency met on one side only is a change someone made by hand, with a
// changeset of its own to write: only updates are reported.
export function listDependencyUpdates(baseImporter, headImporter, projectPath) {
  const base = listShipped(baseImporter, projectPath);
  const head = listShipped(headImporter, projectPath);
  const updates = [];

  for (const [name, after] of Object.entries(head)) {
    const before = base[name];
    // A workspace sibling is versioned by changesets itself.
    if (!before || after.version.startsWith("link:")) continue;

    const fromVersion = withoutPeers(before.version);
    const toVersion = withoutPeers(after.version);
    if (fromVersion !== toVersion) {
      updates.push({ name, kind: "version", from: fromVersion, to: toVersion });
    } else if (before.specifier !== after.specifier) {
      updates.push({
        name,
        kind: "range",
        from: before.specifier,
        to: after.specifier,
      });
    }
  }
  return updates.sort((a, b) => a.name.localeCompare(b.name));
}

function joinList(items) {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export function writeSummary(updates) {
  const versions = updates
    .filter((update) => update.kind === "version")
    .map(({ name, from, to }) => `\`${name}\` from ${from} to ${to}`);
  const ranges = updates
    .filter((update) => update.kind === "range")
    .map(({ name, from, to }) => `\`${name}\` from \`${from}\` to \`${to}\``);

  const sentences = [];
  if (versions.length > 0) sentences.push(`Update ${joinList(versions)}.`);
  if (ranges.length > 0) {
    sentences.push(`Raise the required range of ${joinList(ranges)}.`);
  }
  return sentences.join(" ");
}

function readPackage(projectPath) {
  const file = join(ROOT, projectPath, "package.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

// The packages a changeset added on this branch already bumps.
function listCoveredPackages(baseCommit) {
  const added = git(
    "diff",
    "--name-only",
    "--diff-filter=A",
    baseCommit,
    "--",
    CHANGESET_DIR,
  )
    .split("\n")
    .filter((file) => file.endsWith(".md"));
  const untracked = git(
    "ls-files",
    "--others",
    "--exclude-standard",
    "--",
    CHANGESET_DIR,
  )
    .split("\n")
    .filter((file) => file.endsWith(".md"));

  const covered = new Set();
  for (const file of [...added, ...untracked]) {
    const frontmatter = readFileSync(join(ROOT, file), "utf8").split("---")[1];
    for (const match of (frontmatter ?? "").matchAll(/^["']?([^"'\s:]+)/gm)) {
      covered.add(match[1]);
    }
  }
  return covered;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { write: { type: "boolean", default: false } },
  });
  const [baseRef] = positionals;
  if (!baseRef) fail(USAGE);

  // The merge base, so what landed on the base branch since is not counted.
  const baseCommit = git("merge-base", baseRef, "HEAD").trim();
  const baseImporters = readImporters(git("show", `${baseCommit}:${LOCKFILE}`));
  const headImporters = readImporters(
    readFileSync(join(ROOT, LOCKFILE), "utf8"),
  );
  const covered = listCoveredPackages(baseCommit);

  let owed = 0;
  for (const [projectPath, headImporter] of Object.entries(headImporters)) {
    const manifest = readPackage(projectPath);
    const baseImporter = baseImporters[projectPath];
    if (!manifest || manifest.private || !baseImporter) continue;

    const updates = listDependencyUpdates(
      baseImporter,
      headImporter,
      projectPath,
    );
    if (updates.length === 0) continue;

    const summary = writeSummary(updates);
    if (covered.has(manifest.name)) {
      console.log(`${manifest.name}: already has a changeset. ${summary}`);
      continue;
    }

    owed += 1;
    // Named after its content, so two pull requests never add the same file.
    const hash = createHash("sha256")
      .update(manifest.name + summary)
      .digest("hex")
      .slice(0, 8);
    const file = join(
      CHANGESET_DIR,
      `dependencies-${manifest.name.split("/").at(-1)}-${hash}.md`,
    );
    if (values.write) {
      writeFileSync(
        join(ROOT, file),
        `---\n"${manifest.name}": patch\n---\n\n${summary}\n`,
      );
      console.log(`${manifest.name}: wrote ${file}. ${summary}`);
    } else {
      console.log(`${manifest.name}: owes a changeset. ${summary}`);
    }
  }

  if (owed === 0) {
    console.log("No published package owes a changeset for its dependencies.");
  } else if (!values.write) {
    console.log("Run again with --write to add the changesets.");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
