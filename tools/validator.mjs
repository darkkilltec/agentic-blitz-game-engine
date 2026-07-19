// The one ajv setup for world validation. Consumers: tools/validate.mjs (CLI)
// and the /api/edit endpoint (vite.config.ts / server/edit.mjs).
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Compile a validator for a world schema file (default: the repo schema). */
export function createWorldValidator(schemaPath = join(ROOT, "schema", "world.schema.json")) {
  const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);

  /** Returns [] when valid, else readable "path: message" strings. */
  return function validateWorld(data) {
    if (validate(data)) return [];
    return (validate.errors ?? []).map(
      (err) => `${err.instancePath || "(root)"}: ${err.message}`
    );
  };
}
