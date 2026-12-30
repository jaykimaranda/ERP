"use client";

import { useState } from "react";
import { EntryScreen } from "@/components/erp/entry-screen";
import { Form, PasswordField, TextField } from "@/components/erp/form";
import { checkSession, logIn } from "@/lib/accounts";
import { api, ApiError, messageOf } from "@/lib/api";
import { checkName, checkPassword, checkUsername } from "@/lib/user-rules";

/** Makes the first admin. Only while there are no users, and only on the computer where the backend runs. */
export function SetupView({ url }: { url: string }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wrong = {
    name: checkName(name), username: checkUsername(username), password: checkPassword(password),
    again: again === password ? undefined : "The two passwords are different.",
  };
  const edit = (set: (value: string) => void) => (value: string) => { setError(null); set(value); };

  async function submit() {
    setTried(true);
    setError(null);
    if (Object.values(wrong).some(Boolean)) return;
    setBusy(true);
    try {
      await api(url, "POST", { name, username, password });
    } catch (failed) {
      setBusy(false);
      // This address only works on the computer itself, so a phone can't reach it.
      const elsewhere = failed instanceof ApiError && failed.status === 0;
      setError(elsewhere ? "Open this page on the computer where the ERP runs." : messageOf(failed));
      if (failed instanceof ApiError && failed.status === 409) void checkSession();
      return;
    }
    // If only this part fails, the login screen takes over.
    await logIn(username, password).catch(checkSession);
  }

  return (
    <EntryScreen title="Set up the first admin" text="This is only needed once. You can add your staff after this.">
      <Form ownMessages onSubmit={submit} error={error} submitLabel={busy ? "Setting up..." : "Create admin"} disabled={busy}>
        <TextField label="Your name" value={name} onValue={edit(setName)} autoComplete="name" maxLength={80} error={tried ? wrong.name : undefined} />
        <TextField
          label="Username" value={username} onValue={edit(setUsername)} autoComplete="username" autoCapitalize="none" spellCheck={false}
          error={tried ? wrong.username : undefined}
        />
        <PasswordField
          label="Password (at least 10 characters)" value={password} onValue={edit(setPassword)} autoComplete="new-password"
          error={tried ? wrong.password : undefined}
        />
        <PasswordField
          label="Password again" value={again} onValue={edit(setAgain)} autoComplete="new-password"
          error={tried && !wrong.password ? wrong.again : undefined}
        />
      </Form>
    </EntryScreen>
  );
}
