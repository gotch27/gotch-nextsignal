import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export type ConfigProvider = {
  name: string;
  load(): Promise<Record<string, unknown>> | Record<string, unknown>;
};

export type ConfigSchema = {
  parse?(value: unknown): unknown;
  safeParse?(value: unknown): { success: true; data: unknown } | { success: false; error: unknown };
};

export type Config = {
  get<T = unknown>(path: string): T | undefined;
  get<T>(path: string, fallback: T): T;
  require<T = unknown>(path: string): T;
  load(): Promise<void>;
  snapshot(): Record<string, unknown>;
};

export type CreateConfigOptions = {
  providers?: ConfigProvider[];
  schema?: ConfigSchema;
};

export function createConfig(options: CreateConfigOptions = {}): Config {
  let loaded = false;
  let loadPromise: Promise<void> | undefined;
  let data: Record<string, unknown> = {};

  async function load() {
    if (loaded) return;
    if (loadPromise) return loadPromise;

    loadPromise = (async () => {
      let merged: Record<string, unknown> = {};
      for (const provider of options.providers ?? []) {
        const providerData = await provider.load();
        merged = deepMerge(merged, providerData);
      }

      if (options.schema?.safeParse) {
        const result = options.schema.safeParse(merged);
        if (result.success === false) {
          throw new Error(`Invalid NextSignal configuration: ${String(result.error)}`);
        }
        merged = result.data as Record<string, unknown>;
      } else if (options.schema?.parse) {
        merged = options.schema.parse(merged) as Record<string, unknown>;
      }

      data = merged;
      loaded = true;
    })().catch((error) => {
      loadPromise = undefined;
      throw error;
    });

    return loadPromise;
  }

  return {
    get(path, fallback?) {
      const value = getPath(data, path);
      return (value === undefined ? fallback : value) as any;
    },
    require(path) {
      const value = getPath(data, path);
      if (value === undefined) {
        throw new Error(`Missing required config value: ${path}`);
      }
      return value as any;
    },
    load,
    snapshot() {
      return structuredClone(data);
    }
  };
}

export function objectConfigProvider(data: Record<string, unknown>, name = "object"): ConfigProvider {
  return {
    name,
    load() {
      return data;
    }
  };
}

export function jsonConfigProvider(
  filePath: string,
  options: { optional?: boolean; name?: string } = {}
): ConfigProvider {
  return {
    name: options.name ?? `json:${filePath}`,
    async load() {
      try {
        const content = await readFile(resolve(filePath), "utf8");
        return JSON.parse(content) as Record<string, unknown>;
      } catch (error) {
        if (options.optional) return {};
        throw error;
      }
    }
  };
}

export function envConfigProvider(options: { prefix?: string; name?: string } = {}): ConfigProvider {
  return {
    name: options.name ?? "env",
    load() {
      const prefix = options.prefix ?? "";
      const result: Record<string, unknown> = {};

      for (const [key, value] of Object.entries(process.env)) {
        if (!key.startsWith(prefix) || value === undefined) continue;

        const rawPath = key.slice(prefix.length).toLowerCase().replaceAll("__", ".");
        setPath(result, rawPath, value);
      }

      return result;
    }
  };
}

function getPath(source: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[segment];
  }, source);
}

function setPath(target: Record<string, unknown>, path: string, value: unknown) {
  const segments = path.split(".").filter(Boolean);
  let current = target;

  for (const [index, segment] of segments.entries()) {
    if (index === segments.length - 1) {
      current[segment] = value;
      return;
    }

    const next = current[segment];
    if (!next || typeof next !== "object" || Array.isArray(next)) {
      current[segment] = {};
    }
    current = current[segment] as Record<string, unknown>;
  }
}

function deepMerge(left: Record<string, unknown>, right: Record<string, unknown>): Record<string, unknown> {
  const result = { ...left };

  for (const [key, value] of Object.entries(right)) {
    const existing = result[key];
    if (isPlainObject(existing) && isPlainObject(value)) {
      result[key] = deepMerge(existing, value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
