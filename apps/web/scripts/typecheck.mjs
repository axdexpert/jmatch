/**
 * Type checks the app. @twoux/ui ships TypeScript source, so tsc also checks it with this
 * app's stricter flags (noUncheckedIndexedAccess), which it isn't written for. Errors in
 * dependencies are counted but only errors in the app fail the check.
 */
import { spawnSync } from "node:child_process";

const { stdout, stderr, error } = spawnSync("tsc", ["--pretty", "false"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
if (error) throw error;

const errors = (stdout + stderr).split("\n").filter((line) => /error TS\d+/.test(line));
const ours = errors.filter((line) => !line.includes("node_modules/"));

if (ours.length > 0) console.error(ours.join("\n"));
console.log(`${ours.length} type errors in the app, ${errors.length - ours.length} ignored in dependencies.`);
process.exit(ours.length > 0 ? 1 : 0);
