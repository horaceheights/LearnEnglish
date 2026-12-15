import { getAdminSummary } from "../../lib/adminApi";
import { getAdminAccess } from "../../lib/adminSession";
import AdminDashboard from "./AdminDashboard";
import AdminGate from "./AdminGate";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const access = await getAdminAccess();
  if (access.status !== "allowed") return <AdminGate access={access} />;

  let summary;

  try {
    summary = await getAdminSummary();
  } catch (error) {
    return (
      <main className={styles.page}>
        <section className={styles.errorCard}>
          <p className={styles.eyebrow}>Testing dashboard</p>
          <h1>Admin dashboard</h1>
          <p>Could not load tracking data: {error.message}</p>
        </section>
      </main>
    );
  }

  return <AdminDashboard summary={summary} />;
}
