import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import ts from "typescript";

export const CODE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const DECLARATION_FILE = /\.d\.[cm]?ts$/;

/**
 * The files the workspace's types are made of, each with its hash and what it
 * imports. It starts from the workspace and follows imports out of it, into
 * the other packages of the repository, and stops at installed packages: the
 * lockfile in the key answers for those.
 *
 * @param {string[]} roots
 * @param {ts.CompilerOptions} options
 * @param {string} workspaceDir
 */
export function readImportGraph(roots, options, workspaceDir) {
  const resolutionCache = ts.createModuleResolutionCache(
    workspaceDir,
    (name) => name,
    options,
  );
  /** @type {Map<string, { hash: string, imports: string[], isAmbient: boolean }>} */
  const nodes = new Map();
  const pending = [...roots];

  while (pending.length > 0) {
    const file = pending.pop();
    if (nodes.has(file) || !fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, "utf8");
    const node = {
      hash: createHash("sha1").update(content).digest("hex"),
      imports: [],
      isAmbient: false,
    };
    nodes.set(file, node);
    if (!CODE_FILE.test(file)) continue;

    // A declaration file, a `declare global` or `declare module` block, or a
    // script with no import or export: its declarations are global.
    node.isAmbient =
      DECLARATION_FILE.test(file) ||
      /\bdeclare\s+(?:global|module)\b/.test(content) ||
      !/\b(?:import|export)\b/.test(content);

    const { importedFiles, referencedFiles } = ts.preProcessFile(
      content,
      true,
      true,
    );
    for (const { fileName } of referencedFiles) {
      node.imports.push(path.resolve(path.dirname(file), fileName));
    }
    for (const { fileName } of importedFiles) {
      const { resolvedModule } = ts.resolveModuleName(
        fileName,
        file,
        options,
        ts.sys,
        resolutionCache,
      );
      const target = resolvedModule?.resolvedFileName;
      if (!target || target.includes("/node_modules/")) continue;
      node.imports.push(target);
    }
    pending.push(...node.imports);
  }
  return nodes;
}
