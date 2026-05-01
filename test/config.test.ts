import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import {
  createConfig,
  envConfigProvider,
  jsonConfigProvider,
  objectConfigProvider
} from "../src/config";

const envKeysToRestore = new Map<string, string | undefined>();

afterEach(() => {
  for (const [key, value] of envKeysToRestore) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  envKeysToRestore.clear();
});

describe("configuration", () => {
  it("loads object providers and resolves nested paths", async () => {
    const config = createConfig({
      providers: [
        objectConfigProvider({
          email: {
            sender: "hello@nextsignal.local"
          }
        })
      ]
    });

    await config.load();

    expect(config.get("email.sender")).toBe("hello@nextsignal.local");
    expect(config.get("missing.value", "fallback")).toBe("fallback");
    expect(config.require("email.sender")).toBe("hello@nextsignal.local");
  });

  it("merges providers in order with later providers overriding earlier values", async () => {
    const config = createConfig({
      providers: [
        objectConfigProvider({
          email: {
            sender: "default@nextsignal.local",
            replyTo: "support@nextsignal.local"
          }
        }),
        objectConfigProvider({
          email: {
            sender: "override@nextsignal.local"
          }
        })
      ]
    });

    await config.load();

    expect(config.get("email.sender")).toBe("override@nextsignal.local");
    expect(config.get("email.replyTo")).toBe("support@nextsignal.local");
  });

  it("loads JSON providers", async () => {
    const dir = await mkdtemp(join(tmpdir(), "nextsignal-config-"));
    const file = join(dir, "config.json");
    await writeFile(file, JSON.stringify({ app: { environment: "test" } }), "utf8");

    try {
      const config = createConfig({
        providers: [jsonConfigProvider(file)]
      });

      await config.load();

      expect(config.require("app.environment")).toBe("test");
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  it("loads environment variables with prefix and double-underscore paths", async () => {
    setEnv("APP_EMAIL__SENDER", "env@nextsignal.local");

    const config = createConfig({
      providers: [envConfigProvider({ prefix: "APP_" })]
    });

    await config.load();

    expect(config.require("email.sender")).toBe("env@nextsignal.local");
  });

  it("throws for missing required values", async () => {
    const config = createConfig();
    await config.load();

    expect(() => config.require("email.sender")).toThrow("Missing required config value: email.sender");
  });

  it("validates configuration through safeParse schemas", async () => {
    const config = createConfig({
      providers: [objectConfigProvider({ email: { sender: "hello@nextsignal.local" } })],
      schema: {
        safeParse(value) {
          return { success: true, data: value };
        }
      }
    });

    await expect(config.load()).resolves.toBeUndefined();
  });
});

function setEnv(key: string, value: string) {
  if (!envKeysToRestore.has(key)) {
    envKeysToRestore.set(key, process.env[key]);
  }
  process.env[key] = value;
}

