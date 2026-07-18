import Ajv2020 from "ajv/dist/2020";
import type { ValidateFunction } from "ajv";

let validator: ValidateFunction | null = null;

async function getValidator(): Promise<ValidateFunction> {
  if (!validator) {
    const res = await fetch("/schema/world.schema.json");
    if (!res.ok) throw new Error(`Could not load schema (${res.status})`);
    const schema = await res.json();
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    validator = ajv.compile(schema);
  }
  return validator;
}

export type ValidationResult = { ok: true; data: unknown } | { ok: false; errors: string[] };

/** Validate raw world JSON text. Returns parsed data or a readable error list. */
export async function validateWorld(text: string): Promise<ValidationResult> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (exc) {
    return { ok: false, errors: [`Invalid JSON: ${(exc as Error).message}`] };
  }

  const validate = await getValidator();
  if (validate(data)) return { ok: true, data };

  const errors = (validate.errors ?? []).map(
    (e) => `${e.instancePath || "(root)"}: ${e.message ?? "invalid"}`
  );
  return { ok: false, errors };
}

const overlay = document.getElementById("error-overlay") as HTMLElement;
const errorList = document.getElementById("error-list") as HTMLElement;

export function showErrors(worldPath: string, errors: string[]): void {
  errorList.textContent = `${worldPath}\n\n${errors.join("\n")}`;
  overlay.style.display = "block";
}

export function hideErrors(): void {
  overlay.style.display = "none";
}
