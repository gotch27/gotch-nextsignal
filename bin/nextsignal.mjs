#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const templateRoot = resolve(root, "templates/basic-next-app");
const packageVersion = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version;

const args = process.argv.slice(2);
const command = args[0] === "create" ? args.shift() : "create";
const targetArg = args.find((arg) => !arg.startsWith("-"));
const force = args.includes("--force");

if (args.includes("--help") || args.includes("-h")) {
  printHelp();
  process.exit(0);
}

if (command !== "create") {
  fail(`Unknown command: ${command}`);
}

if (!targetArg) {
  fail("Missing project directory.");
}

const targetDirectory = resolve(process.cwd(), targetArg);
const projectName = sanitizePackageName(targetDirectory);

if (!existsSync(templateRoot)) {
  fail(`Template not found: ${templateRoot}`);
}

if (existsSync(targetDirectory) && readdirSync(targetDirectory).length > 0 && !force) {
  fail(`Target directory is not empty: ${targetDirectory}\nUse --force to scaffold into it anyway.`);
}

mkdirSync(targetDirectory, { recursive: true });
copyTemplate(templateRoot, targetDirectory, {
  "__NEXTSIGNAL_APP_NAME__": projectName,
  "__NEXTSIGNAL_PACKAGE_VERSION__": packageVersion
});

console.log(`Created NextSignal app at ${targetDirectory}`);
console.log("");
console.log("Next steps:");
console.log(`  cd ${targetArg}`);
console.log("  npm install");
console.log("  npm run dev");
console.log("");
console.log("Optional worker:");
console.log("  npm run worker");

function copyTemplate(source, destination, replacements) {
  for (const entry of readdirSync(source)) {
    const sourcePath = resolve(source, entry);
    const destinationPath = resolve(destination, entry === "_gitignore" ? ".gitignore" : entry);
    const stats = statSync(sourcePath);

    if (stats.isDirectory()) {
      mkdirSync(destinationPath, { recursive: true });
      copyTemplate(sourcePath, destinationPath, replacements);
      continue;
    }

    if (isTextFile(sourcePath)) {
      let content = readFileSync(sourcePath, "utf8");
      for (const [key, value] of Object.entries(replacements)) {
        content = content.replaceAll(key, value);
      }
      writeFileSync(destinationPath, content);
    } else {
      cpSync(sourcePath, destinationPath);
    }
  }
}

function isTextFile(file) {
  return /\.(?:css|env|example|json|local|md|mjs|ts|tsx|txt)$/.test(file) || file.endsWith(".gitignore");
}

function sanitizePackageName(value) {
  return value
    .split(/[\\/]/)
    .filter(Boolean)
    .at(-1)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "") || "nextsignal-app";
}

function fail(message) {
  console.error(message);
  console.error("");
  printHelp();
  process.exit(1);
}

function printHelp() {
  console.log(`Usage:
  nextsignal create <project-directory>
  create-nextsignal-app <project-directory>

Options:
  --force    Scaffold into a non-empty directory
  --help     Show this help message`);
}
