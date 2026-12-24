"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { deleteLearnerAction as deleteLearner, resetLearnerProgressAction as resetLearnerProgress } from "./actions";
import styles from "./admin.module.css";

export default function LearnerActions({ learner }) {
  const router = useRouter();
  const [working, setWorking] = useState(null);
  const [error, setError] = useState("");

  async function runAction(action) {
    const isReset = action === "reset";
    const message = isReset
      ? `Reset all lesson progress for ${learner.display_name}? The learner profile will remain.`
      : `Permanently delete ${learner.display_name} and all of their lesson data?`;

    if (!window.confirm(message)) return;

    setWorking(action);
    setError("");
    try {
      if (isReset) {
        await resetLearnerProgress(learner.id);
      } else {
        await deleteLearner(learner.id);
      }
      router.refresh();
    } catch (actionError) {
      setError(actionError.message || "The action could not be completed.");
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className={styles.buttons} style={{ flexWrap: "nowrap" }}>
      <button
        type="button"
        disabled={Boolean(working)}
        onClick={() => runAction("reset")}
      >
        {working === "reset" ? "Resetting…" : "Reset"}
      </button>
      <button
        type="button"
        disabled={Boolean(working)}
        onClick={() => runAction("delete")}
        className={styles.danger}
      >
        {working === "delete" ? "Deleting…" : "Delete"}
      </button>
      {error && <span title={error} className={styles.formError}>Failed</span>}
    </div>
  );
}
