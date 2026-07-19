// Semantic validation rules (beyond JSON Schema): unique ids, no dangling
// signal targets, key doors declare their key. DoD: a dangling target id
// must fail with a readable error.
import assert from "node:assert/strict";
import test from "node:test";
import { createWorldValidator } from "../tools/validator.mjs";

const validateWorld = createWorldValidator();

const world = (objects) => ({
  formatVersion: 0,
  meta: { name: "t" },
  objects: [{ type: "floor", size: [10, 10] }, ...objects],
});

test("valid signal wiring passes", () => {
  const errors = validateWorld(
    world([
      { type: "door", id: "exit", pos: [0, 0, -5], behavior: { opensOn: "switch" } },
      { type: "switch", id: "lever", pos: [1, 0, 0], targets: ["exit"] },
      { type: "pressure-plate", pos: [2, 0, 0], targets: ["exit"] },
      { type: "zone-trigger", pos: [0, 1, 0], size: [2, 2, 2], onEnter: ["exit"], onExit: ["exit"] },
      { type: "pickup-key", pos: [3, 0.5, 0], keyId: "gold" },
      { type: "door", pos: [0, 0, 5], behavior: { opensOn: "key", keyId: "gold" } },
    ])
  );
  assert.deepEqual(errors, []);
});

test("dangling target id fails with a readable error", () => {
  const errors = validateWorld(
    world([{ type: "switch", id: "lever", pos: [1, 0, 0], targets: ["no-such-door"] }])
  );
  assert.equal(errors.length, 1);
  assert.match(errors[0], /\/objects\/1\/targets\/0: no object with id "no-such-door"/);
});

test("duplicate ids fail", () => {
  const errors = validateWorld(
    world([
      { type: "box", id: "crate", pos: [0, 0.4, 0], size: [1, 1, 1] },
      { type: "box", id: "crate", pos: [2, 0.4, 0], size: [1, 1, 1] },
    ])
  );
  assert.equal(errors.length, 1);
  assert.match(errors[0], /duplicate id "crate"/);
});

test("key door without keyId fails", () => {
  const errors = validateWorld(
    world([{ type: "door", pos: [0, 0, -5], behavior: { opensOn: "key" } }])
  );
  assert.equal(errors.length, 1);
  assert.match(errors[0], /opensOn "key" requires keyId/);
});

test("unknown object type is still a schema error", () => {
  const errors = validateWorld(world([{ type: "teleporter", pos: [0, 0, 0] }]));
  assert.ok(errors.length > 0);
});
