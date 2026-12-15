import { Hanken_Grotesk } from "next/font/google";

import { getAdminSummary } from "../../lib/adminApi";
import { getAdminAccess } from "../../lib/adminSession";
import AdminDashboard from "./AdminDashboard";
import AdminGate from "./AdminGate";

export const dynamic = "force-dynamic";
export const metadata = { title: "SpanGlish admin" };

const font = Hanken_Grotesk({ subsets: ["latin"], display: "swap" });

export default async function AdminPage() {
  const access = await getAdminAccess();
  if (access.status !== "allowed") return <div className={font.className}><AdminGate access={access} /></div>;

  let summary = null;
  let error = "";
  try {
    summary = await getAdminSummary();
  } catch (loadError) {
    error = loadError.message;
  }

  // Spending loads on its own, so each can still open when the other fails.
  return <div className={font.className}><AdminDashboard summary={summary} error={error} now={Date.now()} /></div>;
}
