"use client";

import { useState } from "react";
import { Form, PasswordField, TextField } from "@/components/erp/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { logIn, SAMPLE_LOGINS } from "@/lib/accounts";

/** Shown instead of any page until someone logs in. The address stays, so they land where they were going. */
export function LoginView() {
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
    const worked = await logIn(username, password);
    if (worked) return;
    setBusy(false);
    // Doesn't say which of the two was wrong, so nobody can find out which usernames exist.
    setError("Wrong username or password.");
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm animate-enter space-y-4">
        <p className="flex items-center justify-center gap-2">
          <span className="text-xl font-semibold tracking-tight">Small ERP</span>
          <Badge variant="outline" className="bg-card font-normal text-muted-foreground">Sample data</Badge>
        </p>
        <Card>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-base font-semibold">Log in</h1>
              <p className="text-[13px] text-muted-foreground">Enter your username and password.</p>
            </div>
            <Form ownMessages onSubmit={submit} error={error} submitLabel="Log in" disabled={busy}>
              <TextField
                label="Username" value={username} onValue={edit(setUsername)} autoComplete="username" autoCapitalize="none" spellCheck={false}
                error={tried && !username.trim() ? "Enter your username." : undefined}
              />
              <PasswordField
                label="Password" value={password} onValue={edit(setPassword)} autoComplete="current-password"
                error={tried && !password ? "Enter your password." : undefined}
              />
            </Form>
          </CardContent>
        </Card>
        <section aria-label="Sample logins" className="space-y-2 text-[13px]">
          <p className="text-center text-muted-foreground">
            This login is only a sample. Pick one below, and don&apos;t type a real password.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {SAMPLE_LOGINS.map(({ account, password: sample }) => (
              <Button
                key={account.username} type="button" variant="outline" className="h-auto flex-col gap-0.5 bg-card py-2.5 md:h-auto"
                onClick={() => { setError(null); setTried(false); setUsername(account.username); setPassword(sample); }}
              >
                <span>{account.role}</span>
                <span className="text-xs font-normal text-muted-foreground">{account.username} / {sample}</span>
              </Button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
