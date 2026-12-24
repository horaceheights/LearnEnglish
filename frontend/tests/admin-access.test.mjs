import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { adminAccessFor } from "../lib/adminAccess.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const status = (userId, allowedIds, clerkConfigured = true) => adminAccessFor(userId, { clerkConfigured, allowedIds }).status;

test("only an exactly listed account opens the admin dashboard", () => {
  assert.equal(status("user_owner", "user_owner"), "allowed");
  assert.equal(status("user_owner", "user_other, user_owner"), "allowed");
  assert.equal(status("user_stranger", "user_owner"), "denied");
  assert.equal(status("user_own", "user_owner"), "denied");
  assert.equal(status(null, "user_owner"), "signed-out");
});

test("missing settings keep the dashboard closed", () => {
  for (const allowed of [undefined, "", " , "]) assert.equal(status("user_owner", allowed), "denied");
  assert.equal(status("user_owner", "user_owner", false), "unavailable");
  assert.equal(status(null, ","), "signed-out");
});

test("the page and every admin request check the session first", () => {
  const page = read("../app/admin/page.js");
  assert.ok(page.indexOf('access.status !== "allowed"') > 0);
  assert.ok(page.indexOf('access.status !== "allowed"') < page.indexOf("await getAdminSummary()"));
  const api = read("../lib/adminApi.js");
  assert.match(api, /async function adminRequest\([^)]*\) \{\s+await requireAdmin\(\);/);
  assert.equal(api.match(/fetch\(/g).length, 1);
});
