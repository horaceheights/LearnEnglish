// Who may open /admin and use its actions. Everything that is not an exact
// match is refused, so a missing or mistyped setting closes the page.
export function adminAccessFor(userId, { clerkConfigured, allowedIds }) {
  if (!clerkConfigured) return { status: "unavailable" };
  if (!userId) return { status: "signed-out" };
  const allowed = (allowedIds || "").split(",").map((id) => id.trim()).filter(Boolean);
  return allowed.includes(userId) ? { status: "allowed" } : { status: "denied", userId };
}
