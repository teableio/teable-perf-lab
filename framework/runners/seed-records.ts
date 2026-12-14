import { FieldKeyType } from "@teable/core";
import { getRecords } from "../../../utils/init-app";
import { restoreRows } from "../seed-metadata";

export const scanSeedRecords = (
  tableId: string,
  fieldId: string,
  count: number,
  title: (row: number) => string,
  digest: string,
) =>
  restoreRows(fieldId, count, title, digest, (skip, take) =>
    getRecords(tableId, {
      fieldKeyType: FieldKeyType.Id,
      projection: [fieldId],
      skip,
      take,
    }),
  );
