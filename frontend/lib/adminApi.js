import { requireAdmin } from "./adminSession";
import { getApiBaseUrl } from "./api";

// Server-only. Never import this file from a "use client" component --
// doing so would bundle ADMIN_API_KEY into the browser. Admin reads go
// through server components; admin mutations go through server actions
// (see app/admin/actions.js).
function getAdminApiKey() {
  const adminApiKey = process.env.ADMIN_API_KEY?.trim();
  if (!adminApiKey) {
    throw new Error("ADMIN_API_KEY is not configured for the frontend server.");
  }
  return adminApiKey;
}

// Every admin read and mutation passes here, so the sign-in check also covers
// server actions called directly without opening the page.
async function adminRequest(path, options = {}) {
  await requireAdmin();
  const apiBaseUrl = getApiBaseUrl();
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Key": getAdminApiKey(),
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const error = new Error(`API request failed at ${apiBaseUrl}${path}: ${response.status}`);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

export async function getAdminSummary() {
  return adminRequest("/api/admin/summary", { cache: "no-store" });
}

export async function resetLearnerProgress(userId) {
  return adminRequest(`/api/users/${encodeURIComponent(userId)}/activity`, { method: "DELETE" });
}

export async function deleteLearner(userId) {
  return adminRequest(`/api/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
}

export async function getSpending(refresh) {
  return adminRequest(`/api/admin/spending${refresh ? "?refresh=true" : ""}`, { cache: "no-store" });
}

export async function addSpendingEntry({ service, amount, cadence, first_month, note }) {
  return adminRequest("/api/admin/spending/entries", {
    method: "POST",
    body: JSON.stringify({ service, amount, cadence, first_month, note: note || "" }),
  });
}

export async function endSpendingEntry(entryId) {
  return adminRequest(`/api/admin/spending/entries/${encodeURIComponent(entryId)}/end`, { method: "POST" });
}

export async function deleteSpendingEntry(entryId) {
  return adminRequest(`/api/admin/spending/entries/${encodeURIComponent(entryId)}`, { method: "DELETE" });
}
