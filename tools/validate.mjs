#!/usr/bin/env node
// Validate every world in examples/ against schema/world.schema.json.
// Behaviorally equivalent to tools/validate.py, for the npm toolchain.
//
// Usage:  npm run validate   (or: node tools/validate.mjs)
// Exit codes: 0 = all valid, 1 = at least one failure.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const schema = JSON.parse(readFileSync(join(ROOT, "schema", "world.schema.json"), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(schema);

const examplesDir = join(ROOT, "examples");
const files = readdirSync(examplesDir)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => join(examplesDir, f));

if (files.length === 0) {
  console.log("No examples found in examples/.");
  process.exit(1);
}

let failed = false;
for (const path of files) {
  const rel = relative(ROOT, path);
  let data;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (exc) {
    failed = true;
    console.log(`FAIL  ${rel}  (invalid JSON: ${exc.message})`);
    continue;
  }

  if (validate(data)) {
    console.log(`OK    ${rel}`);
  } else {
    failed = true;
    console.log(`FAIL  ${rel}`);
    for (const err of validate.errors) {
      console.log(`      ${err.instancePath || "(root)"}: ${err.message}`);
    }
  }
}

process.exit(failed ? 1 : 0);
