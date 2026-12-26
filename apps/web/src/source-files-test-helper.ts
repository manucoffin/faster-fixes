import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const sourceDir = path.dirname(fileURLToPath(import.meta.url));

/** Every file under a folder, at any depth, that ends with one of the extensions. */
export function filesIn(directory: string, ...extensions: string[]) {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((file) => extensions.some((extension) => file.endsWith(extension)))
    .map((file) => path.join(directory, file));
}

/** A file's path from `src`, with forward slashes. */
export function relative(file: string) {
  return path.relative(sourceDir, file).replace(/\\/g, "/");
}
