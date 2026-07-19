// The one ajv setup for world validation. Consumers: tools/validate.mjs (CLI)
// and the /api/edit endpoint (vite.config.ts / server/edit.mjs).
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Cross-object rules JSON Schema cannot express: unique ids, no dangling
// signal targets, key doors declare their key. Mirrored in tools/validate.py.
function semanticErrors(data) {
  const errors = [];
  const objects = Array.isArray(data?.objects) ? data.objects : [];

  const ids = new Map();
  objects.forEach((obj, i) => {
    if (typeof obj?.id !== "string") return;
    if (ids.has(obj.id)) {
      errors.push(`/objects/${i}/id: duplicate id "${obj.id}" (already used by /objects/${ids.get(obj.id)})`);
    } else {
      ids.set(obj.id, i);
    }
  });

  objects.forEach((obj, i) => {
    for (const prop of ["targets", "onEnter", "onExit"]) {
      const list = obj?.[prop];
      if (!Array.isArray(list)) continue;
      list.forEach((target, j) => {
        if (!ids.has(target)) {
          errors.push(`/objects/${i}/${prop}/${j}: no object with id "${target}"`);
        }
      });
    }
    if (obj?.type === "door" && obj.behavior?.opensOn === "key" && !obj.behavior.keyId) {
      errors.push(`/objects/${i}/behavior: opensOn "key" requires keyId`);
    }
  });

  return errors;
}

/** Compile a validator for a world schema file (default: the repo schema). */
export function createWorldValidator(schemaPath = join(ROOT, "schema", "world.schema.json")) {
  const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);

  /** Returns [] when valid, else readable "path: message" strings. */
  return function validateWorld(data) {
    if (!validate(data)) {
      return (validate.errors ?? []).map(
        (err) => `${err.instancePath || "(root)"}: ${err.message}`
      );
    }
    return semanticErrors(data);
  };
}
