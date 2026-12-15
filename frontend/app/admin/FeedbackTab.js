"use client";

import { useState } from "react";

import { courseName, friendlyDate, isConfusing, percentage, relativeDate } from "./format";
import { Empty, Figures, PageTitle } from "./parts";
import styles from "./admin.module.css";

export default function FeedbackTab({ summary, now }) {
  const [filter, setFilter] = useState("all");
  const { feedback = [], lessons = [] } = summary;
  const names = Object.fromEntries(lessons.map((lesson) => [lesson.id, `${courseName(lesson.course)} lesson ${lesson.number}`]));
  const share = (test) => `${percentage(feedback.filter(test).length, feedback.length)}%`;
  const visible = feedback.filter((item) => filter === "all" || (filter === "confusing" ? isConfusing(item) : item.comment_text));

  return (
    <>
      <PageTitle title="Feedback">What learners say after a lesson. Shows the latest 100 answers.</PageTitle>
      {feedback.length > 0 && <Figures items={[
        { label: "Answers", value: feedback.length },
        { label: "Easy or very easy", value: share((item) => /fácil/i.test(item.clarity_rating ?? "")) },
        { label: "Pictures and audio both helped", value: share((item) => item.learning_support === "Sí, ambos") },
        { label: "Found it confusing", value: feedback.filter(isConfusing).length },
      ]} />}
      <section className={styles.panel}>
        <div className={styles.toolbar}>
          <select aria-label="Show answers" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All answers</option>
            <option value="confusing">Confusing only</option>
            <option value="comments">With a comment</option>
          </select>
        </div>
        <ul className={styles.feedback}>
          {visible.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.display_name}</strong>
                <span>{names[item.lesson_id] || item.lesson_id}</span>
                <span className={styles.tag} data-tone={isConfusing(item) ? "stalled" : "active"}>{item.clarity_rating}</span>
              </div>
              {item.comment_text && <p>{item.comment_text}</p>}
              <small title={friendlyDate(item.submitted_at)}>
                {relativeDate(item.submitted_at, now)}. Scored {item.score} of {item.total_cards}. Did pictures and audio help? {item.learning_support}.{item.app_version ? ` App ${item.app_version}.` : ""}
              </small>
            </li>
          ))}
        </ul>
        {!visible.length && <Empty>{feedback.length ? "No answers match this choice." : "Answers appear here after a learner finishes a lesson and fills in the survey."}</Empty>}
      </section>
    </>
  );
}
