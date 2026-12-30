"use client";

import { useState } from "react";
import { EntryScreen } from "@/components/erp/entry-screen";
import { Form, PasswordField, TextField } from "@/components/erp/form";
import { Button } from "@/components/ui/button";
import { logIn, startDemo } from "@/lib/accounts";
import { messageOf } from "@/lib/api";

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Shown instead of any page until someone logs in. The address stays, so they land where they were going. */
export function LoginView({ note, demo }: { note?: string; demo?: boolean }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function edit(set: (value: string) => void) {
    return (value: string) => { setError(null); set(value); };
  }

  async function submit() {
    setTried(true);
    setError(null);
    if (!username.trim() || !password) return;
    setBusy(true);
    try {
      await logIn(username, password);
    } catch (failed) {
      setError(messageOf(failed));
      setBusy(false);
    }
  }

  /** Fills the boxes in as a small show. The dots are not a password: the backend opens the demo itself. */
  async function tryDemo() {
    setTried(false);
    setError(null);
    setBusy(true);
    setPassword("");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (let n = 1; n <= 4; n++) { setUsername("demo".slice(0, n)); if (!calm) await pause(60); }
    for (let n = 1; n <= 10; n++) { setPassword("*".repeat(n)); if (!calm) await pause(30); }
    try {
      await startDemo();
    } catch (failed) {
      setUsername("");
      setPassword("");
      setError(messageOf(failed));
      setBusy(false);
    }
  }

  return (
    <EntryScreen title="Log in" text={note ?? "Enter your username and password."}>
      <Form ownMessages onSubmit={submit} error={error} submitLabel={busy ? "Logging in..." : "Log in"} disabled={busy}>
        <TextField
          label="Username" value={username} onValue={edit(setUsername)} autoComplete="username" autoCapitalize="none" spellCheck={false}
          error={tried && !username.trim() ? "Enter your username." : undefined}
        />
        <PasswordField
          label="Password" value={password} onValue={edit(setPassword)} autoComplete="current-password"
          error={tried && !password ? "Enter your password." : undefined}
        />
      </Form>
      <p className="text-center text-[13px] text-muted-foreground">Forgot your password? Ask an admin for a new one.</p>
      {demo && (
        <div className="space-y-2 border-t pt-4">
          <Button variant="outline" className="w-full" disabled={busy} onClick={tryDemo}>Try the demo</Button>
          <p className="text-center text-[13px] text-muted-foreground">Look around as a staff member. No password needed.</p>
        </div>
      )}
    </EntryScreen>
  );
}
