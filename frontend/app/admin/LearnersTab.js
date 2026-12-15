"use client";

import { Fragment, useState } from "react";

import { DAY_MS, courseName, friendlyDate, learnerStatus, number, percentage, plural, relativeDate } from "./format";
import LearnerActions from "./LearnerActions";
import { Empty, Figures, Meter, PageTitle } from "./parts";
import styles from "./admin.module.css";

const STATUSES = [["all", "Everyone"], ["active", "Active"], ["in-progress", "In progress"], ["stalled", "Stalled"], ["inactive", "Inactive"], ["not-started", "Not started"]];

function LessonScores({ learner, lessons }) {
  const opened = lessons.filter((lesson) => learner.lesson_scores?.[lesson.id]);
  if (!opened.length) return <Empty>{learner.display_name} has not opened a lesson yet.</Empty>;
  return (
    <ul className={styles.lessonScores}>
      {opened.map((lesson) => {
        const result = learner.lesson_scores[lesson.id];
        const runs = number(result.completed_runs);
        return (
          <li key={lesson.id}>
            <b>{lesson.number}</b>
            <span>{lesson.title}</span>
            <em>{runs ? `${Math.round(number(result.average_score))}%` : "Not finished"}</em>
            <small>{courseName(lesson.course)}{runs > 1 && `, ${runs} runs, best ${Math.round(number(result.best_score))}%`}</small>
          </li>
        );
      })}
    </ul>
  );
}

export default function LearnersTab({ summary, now }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [open, setOpen] = useState(null);
  const { totals = {}, lessons = [], learners = [] } = summary;

  const statuses = Object.fromEntries(learners.map((learner) => [learner.id, learnerStatus(learner, now)]));
  const count = (key) => learners.filter((learner) => statuses[learner.id].key === key).length;
  const activeThisWeek = learners.filter((learner) => now - new Date(learner.last_seen ?? NaN).getTime() <= 7 * DAY_MS).length;
  const firstTry = learners.reduce((sum, learner) => sum + number(learner.first_try_correct), 0);
  const cards = number(totals.cards_practiced);
  const visible = learners.filter((learner) => (
    (learner.display_name ?? "").toLowerCase().includes(search.trim().toLowerCase())
    && (status === "all" || statuses[learner.id].key === status)
  ));

  return (
    <>
      <PageTitle title="Learners" />
      <Figures items={[
        { label: "Learners", value: number(totals.users), note: `${activeThisWeek} active in the last 7 days` },
        { label: "Lessons finished", value: `${percentage(totals.completed_lessons, totals.lesson_visits)}%`, note: `${number(totals.completed_lessons)} of ${number(totals.lesson_visits)} opened` },
        { label: "Right on the first try", value: `${percentage(firstTry, cards)}%`, note: `${cards ? (number(totals.answer_taps) / cards).toFixed(1) : "0"} tries per card` },
        { label: "Need a nudge", value: count("stalled") + count("inactive"), note: `${count("stalled")} stalled, ${count("inactive")} inactive` },
      ]} />

      <section className={styles.panel}>
        <div className={styles.toolbar}>
          <input type="search" aria-label="Find a learner" placeholder="Find a learner" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select aria-label="Show learners by status" value={status} onChange={(event) => setStatus(event.target.value)}>
            {STATUSES.map(([key, label]) => <option key={key} value={key}>{label}{key === "all" ? "" : ` (${count(key)})`}</option>)}
          </select>
        </div>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Learner</th><th>Status</th><th>Last active</th><th>Finished</th><th>First try</th><th className={styles.num}>Tries per card</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead>
            <tbody>
              {visible.map((learner) => {
                const finished = percentage(learner.completed_sessions, learner.visits);
                const right = percentage(learner.first_try_correct, learner.cards_practiced);
                const expanded = open === learner.id;
                return (
                  <Fragment key={learner.id}>
                    <tr>
                      <td>
                        <button type="button" className={styles.rowToggle} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : learner.id)}>{learner.display_name}</button>
                        <small>{plural(number(learner.cards_practiced), "card")} practiced</small>
                      </td>
                      <td><span className={styles.tag} data-tone={statuses[learner.id].key}>{statuses[learner.id].label}</span></td>
                      <td title={friendlyDate(learner.last_seen)}>{relativeDate(learner.last_seen, now)}</td>
                      <td><span className={styles.ratio}>{number(learner.completed_sessions)} of {number(learner.visits)}</span><Meter value={finished} /></td>
                      <td>{learner.cards_practiced ? <><span className={styles.ratio}>{right}%</span><Meter value={right} warn={right < 75} /></> : "No cards yet"}</td>
                      <td className={styles.num}>{learner.cards_practiced ? number(learner.avg_attempts).toFixed(1) : ""}</td>
                      <td><LearnerActions learner={{ id: learner.id, display_name: learner.display_name }} /></td>
                    </tr>
                    {expanded && (
                      <tr className={styles.detail}><td colSpan={7}><div>
                        <LessonScores learner={learner} lessons={lessons} />
                        <p className={styles.fine}>
                          {learner.app_version ? `App version ${learner.app_version}, commit ${learner.release_commit?.slice(0, 7) || "unknown"}, reported ${friendlyDate(learner.app_reported_at)}.` : "This learner's app has not reported its version."}
                        </p>
                      </div></td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {!visible.length && <Empty>No learners match. Clear the search or choose Everyone.</Empty>}
        <p className={styles.fine}>Open a learner to see their lesson scores. Stalled means nothing finished and no visit for 7 days. Inactive means no visit for 14 days.</p>
      </section>
    </>
  );
}
