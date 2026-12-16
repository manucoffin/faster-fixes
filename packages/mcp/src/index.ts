import { createRequire } from "node:module";

import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createBridgeServer, type PackageInfo } from "./bridge";
import { readConfig } from "./config";
import { createInstance, InstanceRefusedError } from "./instance";

// Both `src/` and `dist/` sit one level under the package root.
const packageInfo = createRequire(import.meta.url)(
  "../package.json",
) as PackageInfo;

function stop(sentence: string): never {
  process.stderr.write(`@fasterfixes/mcp: ${sentence}\n`);
  process.exit(1);
}

const read = readConfig(process.env);
if ("error" in read) stop(read.error);

const instance = createInstance({ config: read.config, packageInfo });

try {
  await instance.client();
} catch (error) {
  if (error instanceof InstanceRefusedError) stop(error.message);
  // Anything else may pass: the first call that needs the instance tries again.
  const reason = error instanceof Error ? error.message : String(error);
  process.stderr.write(
    `@fasterfixes/mcp: the Faster Fixes instance could not be reached yet (${reason}). Each call will try again.\n`,
  );
}

serveStdio(() => createBridgeServer(instance, packageInfo), {
  onerror: (error) =>
    process.stderr.write(`@fasterfixes/mcp: ${error.message}\n`),
});
