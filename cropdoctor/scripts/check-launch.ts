/* Run before sharing the site anywhere:  npm run check:launch
 * Reads .env (copy your production values there) and fails if anything that could cost you the contest is wrong. */
const e = process.env;
const live = process.argv.includes("--live");
const problems: string[] = [];
const ok = (cond: boolean, pass: string, fail: string): void => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${cond ? pass : fail}`);
  if (!cond) problems.push(fail);
};
const set = (k: string): boolean => Boolean(e[k] && e[k]!.trim());

ok(set("NEXT_PUBLIC_SHIPORDIE_TRACKER_SRC"), "Ship or Die tracker script is configured", "NEXT_PUBLIC_SHIPORDIE_TRACKER_SRC is empty: copy the snippet from the Ship or Die dashboard BEFORE any visitor or payment");
ok(set("APP_URL") && e.APP_URL!.startsWith("https://"), "APP_URL is https", "APP_URL must be your public https URL");
ok(set("SESSION_SECRET") && e.SESSION_SECRET!.length >= 32, "SESSION_SECRET is long enough", "SESSION_SECRET must be 32+ random characters");
for (const k of ["DATABASE_URL", "DIRECT_URL", "GEMINI_API_KEY", "BREVO_API_KEY", "EMAIL_FROM", "LEMONSQUEEZY_API_KEY", "LEMONSQUEEZY_STORE_ID", "LEMONSQUEEZY_WEBHOOK_SECRET", "LEMONSQUEEZY_VARIANT_STARTER", "LEMONSQUEEZY_VARIANT_PRO"]) {
  ok(set(k), `${k} is set`, `${k} is missing`);
}
if (live) {
  ok(e.LEMONSQUEEZY_TEST_MODE === "false", "Lemon Squeezy is in LIVE mode", "LEMONSQUEEZY_TEST_MODE must be false for the live contest");
  ok(e.ACCEPT_TEST_ORDERS !== "true", "Test orders cannot add credits", "ACCEPT_TEST_ORDERS must be false for the live contest (no test transactions in live mode)");
} else {
  console.log("INFO  Run with --live (npm run check:launch -- --live) for the final pre-launch check of payment mode.");
}
if (problems.length) {
  console.error(`\n${problems.length} problem(s) to fix before launch.`);
  process.exit(1);
}
console.log("\nAll checks passed.");
