import { auth } from "@clerk/nextjs/server";

import { adminAccessFor } from "./adminAccess.mjs";

// Server-only: reads the verified Clerk session, never a client-supplied ID.
export async function getAdminAccess() {
  const clerkConfigured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
  const userId = clerkConfigured ? (await auth()).userId : null;
  return adminAccessFor(userId, { clerkConfigured, allowedIds: process.env.ADMIN_CLERK_USER_IDS });
}

export async function requireAdmin() {
  const access = await getAdminAccess();
  if (access.status !== "allowed") throw new Error("Not authorized.");
}
