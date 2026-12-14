import { createHash } from "node:crypto";

// Descriptions travel in the database dump. Only store the manifest, never
// the per-row data. Include the prefix in the table-properties API budget.
export const describeSeed = (prefix: string, manifest: object) => {
  const description = prefix + JSON.stringify(manifest);
  if (description.length > 2000) {
    throw new Error(`Seed metadata exceeds 2000 characters for ${prefix}`);
  }
  return description;
};

export const seedDigest = (ids: readonly (string | { recordId: string })[]) => {
  const hash = createHash("sha256");
  for (const item of ids) {
    const id = typeof item === "string" ? item : item.recordId;
    hash.update(id).update("\0");
  }
  return hash.digest("hex");
};

type SeedRow = { rowOffset: number; rowNumber: number; recordId: string };
type Page = { records: { id: string; fields: Record<string, unknown> }[] };

// Restore by logical title, independent of pagination order. The digest also
// rejects rows recreated with the same title but a different record id.
export const restoreRows = async (
  fieldId: string,
  count: number,
  title: (row: number) => string,
  digest: string,
  fetchPage: (skip: number, take: number) => Promise<Page>,
) => {
  const positions = new Map<string, number>();
  for (let i = 0; i < count; i++) positions.set(title(i + 1), i);
  const rows: SeedRow[] = [];
  // Probe one extra record, including when the last page is exactly full.
  for (let skip = 0; skip <= count; skip += 1000) {
    const take = Math.min(1000, count - skip + 1);
    const { records } = await fetchPage(skip, take);
    if (records.length !== Math.min(count - skip, take)) {
      throw new Error(`Unexpected seed row count at offset ${skip}`);
    }
    for (const { id, fields } of records) {
      const key = fields[fieldId];
      const offset = typeof key === "string" ? positions.get(key) : undefined;
      if (offset === undefined || rows[offset]) {
        throw new Error("Unexpected or duplicate seed title");
      }
      rows[offset] = { rowOffset: offset, rowNumber: offset + 1, recordId: id };
    }
  }
  if (seedDigest(rows) !== digest)
    throw new Error("Stale seed record identity");
  return rows;
};
