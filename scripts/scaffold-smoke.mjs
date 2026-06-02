import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tempRoot = mkdtempSync(join(tmpdir(), "nextsignal-scaffold-smoke-"));
const appDirectory = join(tempRoot, "demo-app");

try {
  execFileSync("node", ["bin/nextsignal.mjs", "create", appDirectory], {
    cwd: process.cwd(),
    stdio: "inherit"
  });

  assert(existsSync(join(appDirectory, "app/api/health/route.ts")), "health route should exist");
  assert(existsSync(join(appDirectory, "nextsignal/app.ts")), "composition root should exist");
  assert(existsSync(join(appDirectory, "worker/index.ts")), "worker should exist");
  assert(existsSync(join(appDirectory, ".gitignore")), ".gitignore should exist");
  assert(existsSync(join(appDirectory, ".env.local")), "root .env.local should exist");
  assert(
    existsSync(join(appDirectory, ".env.production.local.example")),
    "root .env.production.local.example should exist"
  );
  assert(
    !existsSync(join(appDirectory, "config/.env.development.example")),
    "config/.env.development.example should not exist"
  );
  assert(
    !existsSync(join(appDirectory, "config/.env.production.example")),
    "config/.env.production.example should not exist"
  );

  const packageJson = JSON.parse(readFileSync(join(appDirectory, "package.json"), "utf8"));
  assert(packageJson.dependencies["@gotch/nextsignal"] === "alpha", "template should install alpha package");
  assert(packageJson.dependencies["@next/env"], "template should include @next/env");
  assert(packageJson.scripts.worker === "tsx worker/index.ts", "template should include worker script");

  console.log("Scaffold smoke test passed.");
} finally {
  if (process.env.NEXTSIGNAL_KEEP_SCAFFOLD_TEMP !== "1") {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}
