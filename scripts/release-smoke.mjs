import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = mkdtempSync(join(tmpdir(), "nextsignal-release-smoke-"));
const packDirectory = join(tempRoot, "pack");
const consumerDirectory = join(tempRoot, "consumer");
let failed = false;

try {
  mkdirSync(packDirectory, { recursive: true });
  mkdirSync(consumerDirectory, { recursive: true });

  run("npm", ["pack", "--pack-destination", packDirectory], { cwd: root });

  const tarball = readdirSync(packDirectory)
    .filter((file) => file.endsWith(".tgz"))
    .map((file) => join(packDirectory, file))
    .at(0);

  if (!tarball || !existsSync(tarball)) {
    throw new Error("npm pack did not produce a package tarball.");
  }

  writeFileSync(
    join(consumerDirectory, "package.json"),
    JSON.stringify(
      {
        private: true,
        type: "module",
        dependencies: {
          "@gotch/nextsignal": `file:${tarball}`
        }
      },
      null,
      2
    )
  );

  writeFileSync(
    join(consumerDirectory, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          strict: true,
          target: "ES2022",
          module: "NodeNext",
          moduleResolution: "NodeNext",
          lib: ["ES2022", "DOM"],
          skipLibCheck: false,
          noEmit: true
        },
        include: ["type-smoke.ts"]
      },
      null,
      2
    )
  );

  writeFileSync(join(consumerDirectory, "type-smoke.ts"), typeSmokeSource());
  writeFileSync(join(consumerDirectory, "runtime-smoke.mjs"), runtimeSmokeSource());

  run("npm", ["install", "--ignore-scripts"], { cwd: consumerDirectory });
  run("npm", ["exec", "--", "tsc", "-p", join(consumerDirectory, "tsconfig.json")], { cwd: root });
  run("node", ["runtime-smoke.mjs"], { cwd: consumerDirectory });
  run("npm", ["exec", "--", "nextsignal", "create", "generated-app"], { cwd: consumerDirectory });

  const generatedAppDirectory = join(consumerDirectory, "generated-app");
  if (!existsSync(join(generatedAppDirectory, "app/api/health/route.ts"))) {
    throw new Error("Scaffolded app is missing the health route.");
  }
  if (!existsSync(join(generatedAppDirectory, ".gitignore"))) {
    throw new Error("Scaffolded app is missing .gitignore.");
  }

  console.log("Release smoke test passed.");
} catch (error) {
  failed = true;
  console.error(`Release smoke test failed. Temp project kept at: ${tempRoot}`);
  throw error;
} finally {
  if (!failed && process.env.NEXTSIGNAL_KEEP_SMOKE_TEMP !== "1") {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

function run(command, args, options = {}) {
  console.log(`$ ${command} ${args.join(" ")}`);
  execFileSync(command, args, {
    stdio: "inherit",
    ...options
  });
}

function typeSmokeSource() {
  return `import {
  apiProcess,
  businessProcess,
  createNextSignalApp,
  ok,
  value,
  type Result
} from "@gotch/nextsignal";
import { createNextRoute } from "@gotch/nextsignal/next";
import { createBackgroundHost } from "@gotch/nextsignal/worker";

type Services = {
  seen: string[];
};

const buildGreeting = businessProcess<{ name: string }, { greeting: string }, Services>({
  name: "smoke.buildGreeting",
  auth: () => ok(),
  validate: () => ok(),
  async handle(ctx, input) {
    ctx.services.seen.push(input.name);
    return value({ greeting: \`Hello, \${input.name}.\` });
  }
});

const hello = apiProcess<{ name: string }, { greeting: string; header?: string }, Services>({
  name: "smoke.hello",
  metadata: {
    description: "Packed package route smoke process.",
    tags: ["smoke", "route"],
    owner: "nextsignal",
    version: "0.1.0-alpha.1"
  },
  auth: () => ok(),
  validate: () => ok(),
  async handle(ctx, input) {
    const result: Result<{ greeting: string }> = await ctx.mediator.dispatch("smoke.buildGreeting", input);
    if (!result.ok || !result.data) return result;

    return value({
      greeting: result.data.greeting,
      header: ctx.request?.headers["x-smoke"]
    });
  }
});

const app = createNextSignalApp({
  processes: [buildGreeting, hello],
  services: { seen: [] }
});

const route: (request: Request) => Promise<Response> = createNextRoute(app, "smoke.hello");
const host = createBackgroundHost(app);

void route;
void host;
`;
}

function runtimeSmokeSource() {
  return `import {
  apiProcess,
  businessProcess,
  createNextSignalApp,
  ok,
  value
} from "@gotch/nextsignal";
import { createNextRoute } from "@gotch/nextsignal/next";
import { createBackgroundHost } from "@gotch/nextsignal/worker";

const buildGreeting = businessProcess({
  name: "smoke.buildGreeting",
  auth: () => ok(),
  validate: () => ok(),
  async handle(ctx, input) {
    ctx.services.seen.push(input.name);
    return value({ greeting: \`Hello, \${input.name}.\` });
  }
});

const hello = apiProcess({
  name: "smoke.hello",
  auth: () => ok(),
  validate: () => ok(),
  async handle(ctx, input) {
    const result = await ctx.mediator.dispatch("smoke.buildGreeting", input);
    if (!result.ok || !result.data) return result;

    return value({
      greeting: result.data.greeting,
      header: ctx.request?.headers["x-smoke"],
      runtime: ctx.metadata.runtime
    });
  }
});

const app = createNextSignalApp({
  processes: [buildGreeting, hello],
  services: { seen: [] }
});

const dispatchResult = await app.dispatch("smoke.hello", { name: "Dispatch" });
assert(dispatchResult.ok, "dispatch should return an ok result");
assert(dispatchResult.data?.greeting === "Hello, Dispatch.", "dispatch should run the process");
assert(dispatchResult.data?.runtime === "foreground", "dispatch should use foreground runtime metadata");

const route = createNextRoute(app, "smoke.hello");
const response = await route(
  new Request("http://localhost/api/smoke?name=Route", {
    headers: { "x-smoke": "packed-route" }
  })
);
const routeResult = await response.json();

assert(response.status === 200, "route wrapper should return a 200 response");
assert(routeResult.ok, "route wrapper should return an ok envelope");
assert(routeResult.data?.greeting === "Hello, Route.", "route wrapper should bind query input");
assert(routeResult.data?.header === "packed-route", "route wrapper should pass request headers");
assert(routeResult.data?.runtime === "api", "route wrapper should use api runtime metadata");

const host = createBackgroundHost(app);
await host.start();
await host.stop();

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}
`;
}
