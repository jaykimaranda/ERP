"use client";

import { useState } from "react";
import { EntryScreen } from "@/components/erp/entry-screen";
import { Form, PasswordField, TextField } from "@/components/erp/form";
import { logIn } from "@/lib/accounts";
import { messageOf } from "@/lib/api";

/** Shown instead of any page until someone logs in. The address stays, so they land where they were going. */
export function LoginView({ note }: { note?: string }) {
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
    </EntryScreen>
  );
}
