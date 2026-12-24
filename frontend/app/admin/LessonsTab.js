"use client";

import { courseName, number, percentage, plural } from "./format";
import { Empty, Meter, PageTitle } from "./parts";
import styles from "./admin.module.css";

export default function LessonsTab({ summary }) {
  const { lessons = [], learners = [], difficult_cards: cards = [] } = summary;
  const opened = lessons.map((lesson) => {
    const results = learners.map((learner) => learner.lesson_scores?.[lesson.id]).filter(Boolean);
    const visits = results.reduce((sum, result) => sum + number(result.visits), 0);
    const finished = results.reduce((sum, result) => sum + number(result.completed_runs), 0);
    const points = results.reduce((sum, result) => sum + number(result.average_score) * number(result.completed_runs), 0);
    return { ...lesson, visits, finished, score: finished ? Math.round(points / finished) : null };
  }).filter((lesson) => lesson.visits);

  return (
    <>
      <PageTitle title="Lessons">{opened.length} of {plural(lessons.length, "lesson")} opened so far.</PageTitle>
      <div className={styles.split}>
        <section className={styles.panel}>
          <h2>How each lesson is going</h2>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead><tr><th>Lesson</th><th>Finished</th><th className={styles.num}>Average score</th></tr></thead>
              <tbody>
                {opened.map((lesson) => (
                  <tr key={lesson.id}>
                    <td><b className={styles.lessonNumber}>{lesson.number}</b> {lesson.title}<small className={styles.course}>{courseName(lesson.course)}</small></td>
                    <td><span className={styles.ratio}>{lesson.finished} of {lesson.visits}</span><Meter value={percentage(lesson.finished, lesson.visits)} /></td>
                    <td className={styles.num}>{lesson.score === null ? "" : `${lesson.score}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!opened.length && <Empty>Lessons appear here once a learner opens one.</Empty>}
        </section>
        <section className={styles.panel}>
          <h2>Cards missed most</h2>
          <ol className={styles.missed}>
            {cards.map((card, index) => (
              <li key={`${card.prompt}-${index}`}>
                <span>{card.prompt}</span>
                <strong>{percentage(card.misses, card.attempts)}%</strong>
                <small>{card.misses} of {card.attempts} tries missed</small>
              </li>
            ))}
          </ol>
          {!cards.length && <Empty>No missed cards yet.</Empty>}
        </section>
      </div>
    </>
  );
}
