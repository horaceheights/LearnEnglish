import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("spending goes through the single admin request, never the public one", () => {
  const api = read("../lib/adminApi.js");
  for (const name of ["getSpending", "addSpendingEntry", "endSpendingEntry", "deleteSpendingEntry"]) {
    assert.match(api, new RegExp(`export async function ${name}\\([^]*?return adminRequest\\(`));
  }
  assert.equal(api.match(/fetch\(/g).length, 1);
  assert.doesNotMatch(read("../app/admin/SpendingTab.js"), /adminApi|fetch\(/);
});

test("an unknown cost is shown as unknown, not as free", () => {
  const tab = read("../app/admin/SpendingTab.js");
  assert.match(tab, /amount === null && .*Not known/);
  assert.match(tab, /Your real total may be higher/);
});
