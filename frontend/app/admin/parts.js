import styles from "./admin.module.css";

export function PageTitle({ title, children, action }) {
  return (
    <div className={styles.pageTitle}>
      <div><h1>{title}</h1>{children && <p>{children}</p>}</div>
      {action}
    </div>
  );
}

export function Figures({ items }) {
  return (
    <dl className={styles.figures}>
      {items.map(({ label, value, note }) => (
        <div key={label}><dt>{label}</dt><dd><strong>{value}</strong>{note && <span>{note}</span>}</dd></div>
      ))}
    </dl>
  );
}

export function Meter({ value, warn }) {
  return (
    <span className={`${styles.meter} ${warn ? styles.meterWarn : ""}`} aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </span>
  );
}

export function Empty({ children }) {
  return <p className={styles.empty}>{children}</p>;
}
