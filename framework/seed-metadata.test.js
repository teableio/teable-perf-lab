import assert from "node:assert/strict";
import test from "node:test";
import { describeSeed, restoreRows, seedDigest } from "./seed-metadata.ts";

const title = (n) => `User-${String(n).padStart(3, "0")}`;
const rows = Array.from({ length: 20_000 }, (_, i) => ({
  id: `rec${String(i).padStart(16, "0")}`,
  fields: { key: title(i + 1) },
}));
const ids = rows.map((row) => row.id);
const page = (data) => async (skip, take) => ({
  records: data.slice(skip, skip + take),
});
const restore = (data, expected = ids) =>
  restoreRows("key", expected.length, title, seedDigest(expected), page(data));

test("large shared fixtures keep a bounded identity and recover every original id in logical order", async () => {
  const prefix = "perf-lab-customer-upsert-computed-flow:";
  const manifest = {
    fixtureVersion: "v2",
    orderCount: rows.length,
    usersTableId: "users",
    purchaseTableId: "purchases",
    orderIdsHash: seedDigest(ids),
  };
  assert.ok(
    (prefix + JSON.stringify({ ...manifest, orderRecordIds: ids })).length >
      2000,
  );
  const description = describeSeed(prefix, manifest);
  assert.ok(description.length <= 2000);
  assert.deepEqual(JSON.parse(description.slice(prefix.length)), manifest);
  const restored = await restore(rows.toReversed());
  assert.deepEqual(
    restored.map((row) => row.recordId),
    ids,
  );
  assert.deepEqual(restored[999], {
    rowOffset: 999,
    rowNumber: 1000,
    recordId: ids[999],
  });
});

test("description budget includes the runner prefix and never truncates JSON", () => {
  const prefix = "perf-lab:";
  const size = 2000 - describeSeed(prefix, { version: "" }).length;
  assert.equal(
    describeSeed(prefix, { version: "x".repeat(size) }).length,
    2000,
  );
  assert.throws(
    () => describeSeed(prefix, { version: "x".repeat(size + 1) }),
    /2000/,
  );
});

test("rejects stale identities, duplicate or invalid titles, short and overfull pages", async () => {
  const sample = rows.slice(0, 1000);
  const expected = ids.slice(0, 1000);
  for (const data of [
    sample.slice(1),
    rows.slice(0, 1001),
    [{ ...sample[0], id: "replacement" }, ...sample.slice(1)],
    [sample[1], ...sample.slice(1)],
    ...["User-000", "User-1001", "Other-001", "User-1", null].map((key) => [
      { ...sample[0], fields: { key } },
      ...sample.slice(1),
    ]),
  ])
    await assert.rejects(restore(data, expected), /seed/i);
  await assert.rejects(restore(sample, expected.toReversed()), /identity/);
});

test("order and field identity distinguish permutations and ambiguous concatenations", () => {
  assert.notEqual(seedDigest(["a", "bc"]), seedDigest(["ab", "c"]));
  assert.notEqual(seedDigest(["a", "b"]), seedDigest(["b", "a"]));
});
