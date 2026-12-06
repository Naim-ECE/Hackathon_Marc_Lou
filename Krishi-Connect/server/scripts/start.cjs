/* Production entry: prepare the database, then start the API.
 * - With committed migrations: prisma migrate deploy (retried, Neon may be waking up).
 * - Without migrations: prisma db push, so a fresh deploy never boots against an empty database.
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const migrationsDir = path.join(root, "prisma", "migrations");
const hasMigrations =
  fs.existsSync(migrationsDir) &&
  fs.readdirSync(migrationsDir).some((name) => fs.statSync(path.join(migrationsDir, name)).isDirectory());
const prismaBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "prisma.cmd" : "prisma");

function run(args) {
  const res = spawnSync(prismaBin, args, { stdio: "inherit", cwd: root, shell: process.platform === "win32" });
  return res.status === 0;
}
function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

if (!hasMigrations) {
  console.warn("[start] prisma/migrations not found: using `prisma db push` (commit migrations for production use).");
}
const args = hasMigrations ? ["migrate", "deploy"] : ["db", "push", "--skip-generate"];
let ok = false;
for (let attempt = 1; attempt <= 4 && !ok; attempt++) {
  ok = run(args);
  if (!ok && attempt < 4) {
    console.warn(`[start] database setup failed (attempt ${attempt}/4), retrying in 6s...`);
    sleep(6000);
  }
}
if (!ok) {
  console.error("[start] database setup failed, exiting.");
  process.exit(1);
}
require("../dist/index.js");
