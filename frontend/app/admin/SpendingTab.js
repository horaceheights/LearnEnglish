"use client";

import { Fragment, useCallback, useEffect, useState } from "react";

import { addSpendingAction, endSpendingAction, loadSpendingAction, removeSpendingAction } from "./actions";
import { friendlyDate, money, monthName, plural } from "./format";
import { Empty, PageTitle } from "./parts";
import styles from "./admin.module.css";

const SOURCES = { live: "Live", saved: "Last reading", typed: "Typed in", estimate: "Estimate", missing: "No amount yet" };
const CADENCES = { monthly: "a month", yearly: "a year", once: "one time" };
const NEW_SERVICE = "__new";
const OWN_GROUP = "Added by you";
const UNREACHABLE = { error: "The page could not reach the server. Try again." };

function niceTop(value) {
  if (value <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((size) => size * step).find((top) => top >= value);
}

function MonthChart({ report }) {
  const { months, totals, known, services } = report;
  const current = months.at(-1);
  const top = niceTop(Math.max(0, ...months.map((month) => totals[month] ?? 0)));
  return (
    <figure className={styles.chart}>
      <figcaption>Known cost by month</figcaption>
      <div className={styles.plot}>
        <div className={styles.axis} aria-hidden="true">{[top, top / 2, 0].map((tick) => <span key={tick}>${tick.toLocaleString("en-US")}</span>)}</div>
        <ul>
          {months.map((month) => {
            const total = totals[month];
            const label = total === null ? "No amounts recorded" : `${money(total)} from ${known[month]} of ${services.length} services`;
            return (
              <li key={month} tabIndex={0} aria-label={`${monthName(month, "long")}: ${label}`}>
                <span className={styles.tooltip} aria-hidden="true"><strong>{monthName(month, "long")}</strong>{label}</span>
                <span className={styles.column}>
                  {total === null && <i>No data</i>}
                  {total !== null && month === current && <b>{money(total)}</b>}
                  {total !== null && <span data-current={month === current} style={{ height: `${(total / top) * 100}%` }} />}
                </span>
                <span className={styles.month}>{monthName(month)}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </figure>
  );
}

function AmountForm({ report, service, onSave, onCancel }) {
  const typeable = report.services.filter((item) => item.source !== "live");
  const [choice, setChoice] = useState(service || typeable[0]?.id || NEW_SERVICE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const failed = await onSave({
      service: choice === NEW_SERVICE ? form.get("name") : choice,
      amount: Number(form.get("amount")),
      cadence: form.get("cadence"),
      first_month: form.get("first_month"),
      note: form.get("note"),
    });
    if (failed) {
      setError(failed);
      setBusy(false);
    }
  }

  return (
    <form className={`${styles.panel} ${styles.form}`} onSubmit={submit}>
      <h2>Add an amount</h2>
      <div className={styles.fields}>
        <label>Service
          <select value={choice} onChange={(event) => setChoice(event.target.value)}>
            {typeable.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            <option value={NEW_SERVICE}>Another service</option>
          </select>
        </label>
        {choice === NEW_SERVICE && <label>Name<input name="name" required maxLength={60} /></label>}
        <label>Amount in US dollars<input name="amount" type="number" min="0" max="100000" step="0.01" inputMode="decimal" required autoFocus /></label>
        <label>How often
          <select name="cadence" defaultValue="monthly"><option value="monthly">Every month</option><option value="yearly">Every year</option><option value="once">One time</option></select>
        </label>
        <label>First month<input name="first_month" type="month" pattern="20[0-9]{2}-[0-9]{2}" placeholder="2026-12" defaultValue={report.months.at(-1)} required /></label>
        <label>Note (optional)<input name="note" maxLength={200} /></label>
      </div>
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <div className={styles.buttons}>
        <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Saving…" : "Save amount"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function ServiceDetail({ service, currentMonth, run, onAdd }) {
  const typedIsHidden = service.entries.length > 0 && (service.source === "live" || service.source === "saved");
  return (
    <div className={styles.serviceDetail}>
      {service.error && <p className={styles.formError}>{service.error}</p>}
      {service.note && <p>{service.note}</p>}
      {service.connect_variable && <p>To read this bill automatically, add a billing key in Render named <code>{service.connect_variable}</code>.</p>}
      {service.entries.map((entry) => (
        <div key={entry.id} className={styles.entry}>
          <span>
            <strong>{money(entry.amount)} {CADENCES[entry.cadence]}</strong>
            {entry.cadence === "once" ? ` in ${monthName(entry.first_month, "long")}` : ` from ${monthName(entry.first_month, "long")}${entry.last_month ? ` to ${monthName(entry.last_month, "long")}` : ""}`}
            {entry.note ? `. ${entry.note}` : ""}
          </span>
          <span className={styles.buttons}>
            {entry.cadence !== "once" && !entry.last_month && <button type="button" onClick={() => run(() => endSpendingAction(entry.id), `Stop counting this after ${monthName(currentMonth, "long")}? Past months stay.`)}>Stop counting</button>}
            <button type="button" className={styles.danger} onClick={() => run(() => removeSpendingAction(entry.id), "Remove this amount from every month?")}>Remove</button>
          </span>
        </div>
      ))}
      {typedIsHidden && <p>Typed amounts only fill months that have no reading from the service.</p>}
      <div className={styles.buttons}>
        {service.source !== "live" && <button type="button" onClick={onAdd}>Add an amount</button>}
        {service.billing_url && <a href={service.billing_url} target="_blank" rel="noreferrer">Open the {service.name} billing page</a>}
      </div>
    </div>
  );
}

function ServiceRow({ service, months, children, expanded, onToggle }) {
  const current = months[0];
  return (
    <>
      <tr>
        <td>
          <button type="button" className={styles.rowToggle} aria-expanded={expanded} onClick={onToggle}>{service.name}</button>
          {service.purpose && <small>{service.purpose}</small>}
        </td>
        {months.map((month) => {
          const amount = service.months[month];
          return (
            <td key={month} className={styles.num} title={SOURCES[service.sources[month]]}>
              {amount === null && <span className={styles.unknown}><span aria-hidden="true">?</span><span className={styles.srOnly}>Not known</span></span>}
              {amount !== null && (month === current ? <strong>{money(amount)}</strong> : money(amount))}
            </td>
          );
        })}
        <td><span className={styles.tag} data-tone={service.error ? "error" : service.source}>{service.error ? "Could not be read" : SOURCES[service.source]}</span></td>
      </tr>
      {expanded && <tr className={styles.detail}><td colSpan={2 + months.length}><div>{children}</div></td></tr>}
    </>
  );
}

export default function SpendingTab() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(null);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    const result = await loadSpendingAction(refresh).catch(() => UNREACHABLE);
    setError(result.error ?? "");
    if (result.data) setReport(result.data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function run(action, question) {
    if (!window.confirm(question)) return;
    const result = await action().catch(() => UNREACHABLE);
    if (result.error) setError(result.error);
    else await load();
  }

  async function save(entry) {
    const result = await addSpendingAction(entry).catch(() => UNREACHABLE);
    if (result.error) return result.error;
    setAdding(null);
    await load();
    return "";
  }

  if (!report) {
    return (
      <>
        <PageTitle title="Spending" />
        {loading ? <Empty>Reading your bills…</Empty> : (
          <div className={styles.notice} role="alert">
            <strong>Spending did not load</strong>
            <p>{error}</p>
            <button type="button" onClick={() => load()}>Try again</button>
          </div>
        )}
      </>
    );
  }

  const { months, totals, services, alerts } = report;
  const current = months.at(-1);
  // Newest first, so this month is visible without scrolling on a phone.
  const columns = [...months].reverse();
  const missing = services.filter((service) => service.source === "missing").length;
  const groups = [...new Set(services.map((service) => service.group))];

  return (
    <>
      <PageTitle title="Spending" action={(
        <div className={styles.buttons}>
          <button type="button" onClick={() => load(true)} disabled={loading}>{loading ? "Reading bills…" : "Check bills now"}</button>
          <button type="button" className={styles.primary} onClick={() => setAdding({ service: "" })}>Add an amount</button>
        </div>
      )} />
      {error && <div className={styles.notice} role="alert"><strong>That did not work</strong><p>{error}</p></div>}

      <section className={styles.spendLead}>
        <div>
          <p>Known cost in {monthName(current, "long")}</p>
          <strong>{money(totals[current])}</strong>
          <p>{missing
            ? `Your real total may be higher: ${plural(missing, "service")} of ${services.length} ${missing === 1 ? "has" : "have"} no amount yet.`
            : "Every service on the list has an amount."}</p>
        </div>
        <MonthChart report={report} />
      </section>

      {alerts.length > 0 && (
        <section className={styles.alerts} aria-label="Needs a look">
          {alerts.map((alert) => <p key={`${alert.service}-${alert.kind}`}><strong>{alert.service} {alert.kind === "increase" ? "went up." : "could not be read."}</strong> {alert.message}</p>)}
        </section>
      )}

      {adding && <AmountForm key={adding.service} report={report} service={adding.service} onSave={save} onCancel={() => setAdding(null)} />}

      <section className={styles.panel}>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead><tr><th>Service</th>{columns.map((month) => <th key={month} className={styles.num}>{monthName(month)}</th>)}<th>Source</th></tr></thead>
            {groups.map((group) => (
              <tbody key={group}>
                <tr className={styles.group}><th colSpan={2 + months.length} scope="rowgroup">{group}</th></tr>
                {services.filter((service) => service.group === group).map((service) => (
                  <Fragment key={service.id}>
                    <ServiceRow service={service} months={columns} expanded={open === service.id} onToggle={() => setOpen(open === service.id ? null : service.id)}>
                      <ServiceDetail service={service} currentMonth={current} run={run} onAdd={() => { setAdding({ service: service.id }); window.scrollTo({ top: 0 }); }} />
                    </ServiceRow>
                  </Fragment>
                ))}
              </tbody>
            ))}
            <tfoot><tr><th scope="row">Known total</th>{columns.map((month) => <td key={month} className={styles.num}>{totals[month] === null ? "" : money(totals[month])}</td>)}<td /></tr></tfoot>
          </table>
        </div>
        <p className={styles.fine}>
          A question mark means the amount is not known, not that it is free. Yearly bills are split into 12 equal months. Amounts are in US dollars and months follow UTC time. Updated {friendlyDate(report.generated_at)}. Live bills are read again after 15 minutes.
        </p>
      </section>
    </>
  );
}
