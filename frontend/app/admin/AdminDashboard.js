"use client";

import { useEffect, useState } from "react";

import FeedbackTab from "./FeedbackTab";
import LearnersTab from "./LearnersTab";
import LessonsTab from "./LessonsTab";
import SpendingTab from "./SpendingTab";
import styles from "./admin.module.css";

const TABS = [
  { id: "learners", label: "Learners", Panel: LearnersTab },
  { id: "lessons", label: "Lessons", Panel: LessonsTab },
  { id: "feedback", label: "Feedback", Panel: FeedbackTab },
  { id: "spending", label: "Spending", Panel: SpendingTab, standalone: true },
];

export default function AdminDashboard({ summary, error, now }) {
  const [active, setActive] = useState("learners");

  // The tab lives in the address, so a reload or bookmark opens the same one.
  useEffect(() => {
    const follow = () => {
      const id = window.location.hash.slice(1);
      setActive(TABS.some((tab) => tab.id === id) ? id : "learners");
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const tab = TABS.find((item) => item.id === active);

  return (
    <div className={styles.shell}>
      <header className={styles.sidebar}>
        <p className={styles.brand}><img src="/neoglot-logo.svg" alt="Neoglot" /> <span>Admin</span></p>
        <nav className={styles.nav} aria-label="Admin sections">
          {TABS.map(({ id, label }) => (
            <a key={id} href={`#${id}`} aria-current={id === active ? "page" : undefined}>{label}</a>
          ))}
        </nav>
        <p className={styles.sidebarNote}>Times are in Mexico City time.</p>
      </header>
      <main className={styles.main}>
        {!tab.standalone && !summary ? (
          <div className={styles.notice} role="alert">
            <strong>Learner data did not load</strong>
            <p>{error} The server may be restarting. Reload the page in a few minutes.</p>
          </div>
        ) : <tab.Panel summary={summary} now={now} />}
      </main>
    </div>
  );
}
