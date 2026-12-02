import fs from "fs";
import path from "path";

let cached: string | null = null;

/**
 * Resolves server/data for both `tsx` (src/lib) and `node dist` (dist/lib).
 * Never downloads anything.
 */
export function getDataDir(): string {
  if (cached) return cached;
  const candidates = [path.resolve(__dirname, "../../data"), path.resolve(__dirname, "../data")];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      cached = candidate;
      return candidate;
    }
  }
  throw new Error(
    `Data directory not found. Looked in:\n  ${candidates.join("\n  ")}\nCopy the supplied server/data folder into the repo (see docs/DATASETS.md).`,
  );
}

export function dataFile(...parts: string[]): string {
  return path.join(getDataDir(), ...parts);
}
