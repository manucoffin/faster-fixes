import { readFileSync } from "node:fs";
import path from "node:path";

// Recorded by hand for #566: two segments per browser, one full page load
// between them.
const FIXTURES = path.join(
  import.meta.dirname,
  "remux-audio-segments.fixtures",
);

type FixtureManifest = {
  segments: { file: string; startedAt: number }[];
  remuxedSeconds: number;
};

export function readAudioFixture(name: string) {
  const directory = path.join(FIXTURES, name);
  const manifest = JSON.parse(
    readFileSync(path.join(directory, "segments.json"), "utf8"),
  ) as FixtureManifest;
  const segments = manifest.segments.map((segment) => ({
    bytes: new Uint8Array(readFileSync(path.join(directory, segment.file))),
    startedAt: segment.startedAt,
  }));
  return { manifest, segments };
}
