"use client";

import { SignIn, SignOutButton } from "@clerk/nextjs";

import styles from "./admin.module.css";

export default function AdminGate({ access }) {
  if (access.status === "signed-out") {
    return (
      <main style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <SignIn routing="hash" forceRedirectUrl="/admin" signUpForceRedirectUrl="/admin" />
      </main>
    );
  }
  return (
    <main className={styles.page}>
      <section className={styles.errorCard}>
        <p className={styles.eyebrow}>Admin dashboard</p>
        <h1>This page is private</h1>
        {access.status === "denied" ? (
          <>
            <p>This account does not have admin access.</p>
            <p>Your account ID: <code>{access.userId}</code></p>
            <SignOutButton redirectUrl="/admin"><button type="button">Use another account</button></SignOutButton>
          </>
        ) : <p>Sign-in is not set up here, so the dashboard stays closed.</p>}
      </section>
    </main>
  );
}
