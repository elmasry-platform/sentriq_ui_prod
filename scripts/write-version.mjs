// Writes public/version.json with the commit this build came from, so the deployed static export can say which main
// commit it is without a Cloudflare API token. Cloudflare Pages sets CF_PAGES_COMMIT_SHA on its own builds; the same
// build run in GitHub Actions sets GITHUB_SHA instead. Neither exists locally, so a local build writes 'unknown'
// rather than failing.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const commit = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || "unknown";
const branch = process.env.CF_PAGES_BRANCH || process.env.GITHUB_REF_NAME || "local";
const payload = { commit, branch, builtAt: new Date().toISOString() };

mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public", "version.json"), `${JSON.stringify(payload)}\n`);
console.log(`public/version.json: ${commit} (${branch})`);
