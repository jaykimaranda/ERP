"use client";

import { useEffect, useState } from "react";
import { Toast } from "@base-ui/react/toast";
import { KeyRound, Pencil, Plus, UserCheck, UserX } from "lucide-react";
import { Confirm } from "@/components/erp/confirm";
import { DataList } from "@/components/erp/data-list";
import { Form, FormDialog, PasswordField, SelectField, TextField } from "@/components/erp/form";
import { PageHeader } from "@/components/erp/page-header";
import { RowMenu } from "@/components/erp/row-menu";
import { StatusBadge } from "@/components/erp/status-badge";
import { matches, Toolbar } from "@/components/erp/toolbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROLES, checkSession, noticeLogout, roleOf, type Account, type Role } from "@/lib/accounts";
import { api, ApiError, messageOf } from "@/lib/api";
import { useErp } from "@/lib/store";
import { useAccount } from "@/lib/use-account";
import { checkName, checkPassword, checkUsername } from "@/lib/user-rules";

type User = Account & { active: boolean };

const FILTERS = ["All", "Active", "Switched off"];
const ROLE_OPTIONS = (Object.keys(ROLES) as Role[]).map((role) => ({ value: role, label: ROLES[role] }));
const statusOf = (user: User) => (user.active ? "Active" : "Switched off");

/** For admins only. The backend refuses everyone else, whatever this screen shows. */
export function UsersView() {
  const account = useAccount();
  if (account?.role === "admin") return <Users me={account} />;
  return (
    <>
      <PageHeader title="Users" description="For admins: who can use the ERP" live />
      <Card className="p-6 text-center text-sm text-muted-foreground">Only admins can see this page.</Card>
    </>
  );
}

function Users({ me }: { me: Account }) {
  const toast = Toast.useToastManager();
  const { data } = useErp();
  const [users, setUsers] = useState<User[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(FILTERS[0]);
  const [dialog, setDialog] = useState<"add" | "edit" | "password" | "off" | null>(null);
  const [chosen, setChosen] = useState<User | null>(null);
  const [changedId, setChangedId] = useState<string | null>(null);

  async function load() {
    try {
      setUsers(await api<User[]>("/api/users"));
      setFailed(null);
    } catch (error) {
      noticeLogout(error);
      setFailed(messageOf(error));
    }
  }
  // Again after every change, because someone else may have changed a user.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the answer comes later, from the backend
  useEffect(() => { void load(); }, [data]);

  const close = () => setDialog(null);
  const open = (next: typeof dialog, user: User) => { setChosen(user); setDialog(next); };

  function saved(user: User, title: string, description?: string) {
    close();
    setUsers((list) => [...(list ?? []).filter((u) => u.id !== user.id), user]);
    setChangedId(user.id);
    toast.add({ title, description });
    if (user.id === me.id) void checkSession();
  }

  async function setActive(user: User, active: boolean) {
    try {
      const next = await api<User>(`/api/users/${user.id}`, "PUT", { active });
      saved(next, `${user.name} switched ${active ? "on" : "off"}`, user.demo
        ? (active ? "Try the demo is back on the login page." : "Try the demo is gone from the login page.")
        : (active ? "They can log in again." : "They can't use the ERP anymore."));
    } catch (error) {
      noticeLogout(error);
      toast.add({ title: "That didn't work", description: messageOf(error) });
    }
  }

  const shown = (users ?? [])
    .filter((u) => matches(search, u.name, u.username, roleOf(u)))
    .filter((u) => filter === "All" || statusOf(u) === filter)
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  const named = (user: User) => (user.id === me.id ? `${user.name} (you)` : user.name);

  return (
    <>
      <PageHeader
        title="Users" description="Who can use the ERP" live
        action={<Button onClick={() => setDialog("add")}><Plus /> <span>Add<span className="max-[359px]:hidden"> user</span></span></Button>}
      />
      {users && <Toolbar search={search} onSearch={setSearch} placeholder="Search users" filter={filter} onFilter={setFilter} options={FILTERS} filterLabel="Show" />}

      {failed ? (
        <Card className="items-center gap-3 p-6 text-center text-sm text-muted-foreground">
          <p role="alert">{failed}</p>
          <Button variant="outline" onClick={load}>Try again</Button>
        </Card>
      ) : !users ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">Loading users...</Card>
      ) : (
        <DataList
          items={shown}
          getKey={(u) => u.id}
          resetKey={`${search}|${filter}`}
          highlight={{ key: changedId, as: "changed", onShown: () => setChangedId(null) }}
          empty="No users match."
          onOpen={(u) => open("edit", u)}
          phone={(u) => ({ title: named(u), detail: u.username, value: roleOf(u), status: <StatusBadge status={statusOf(u)} /> })}
          columns={[
            { header: "Name", cell: named },
            { header: "Username", cell: (u) => u.username },
            { header: "Role", cell: roleOf },
            { header: "Status", cell: (u) => <StatusBadge status={statusOf(u)} /> },
          ]}
          menu={(u) => (
            <RowMenu
              label={`Actions for ${u.name}`}
              actions={[
                { label: "Edit", icon: Pencil, onSelect: () => open("edit", u) },
                ...(u.demo ? [] : [{ label: "Set new password", icon: KeyRound, onSelect: () => open("password", u) }]),
                ...(u.id === me.id ? [] : [u.active
                  ? { label: "Switch off", icon: UserX, onSelect: () => open("off", u) }
                  : { label: "Switch on", icon: UserCheck, onSelect: () => setActive(u, true) }]),
              ]}
            />
          )}
        />
      )}

      <FormDialog guard open={dialog === "add"} onOpenChange={close} title="Add user" description="Give them the username and password yourself. No email is sent.">
        <AddForm onSaved={(user) => saved(user, `${user.name} added`, `They can log in as ${user.username}.`)} />
      </FormDialog>
      {chosen && (
        <>
          <FormDialog guard open={dialog === "edit"} onOpenChange={close} title="Edit user" description={chosen.demo ? "Visitors use this account through Try the demo." : `Logs in as ${chosen.username}`}>
            <EditForm key={chosen.id} user={chosen} isMe={chosen.id === me.id} onSaved={(user) => saved(user, `${user.name} updated`)} />
          </FormDialog>
          <FormDialog
            guard open={dialog === "password"} onOpenChange={close} title={`New password for ${chosen.name}`}
            description={chosen.id === me.id ? "You'll need to log in again with it." : "They are logged out everywhere and need the new password to come back."}
          >
            <NewPasswordForm user={chosen} onSaved={() => { close(); if (chosen.id === me.id) void checkSession(); else toast.add({ title: `New password saved for ${chosen.name}` }); }} />
          </FormDialog>
          <Confirm
            open={dialog === "off"} onClose={close}
            question={{
              title: `Switch off ${chosen.name}?`, text: chosen.demo
                ? "Visitors are logged out, and Try the demo disappears from the login page until you switch it on again."
                : "They are logged out and can't come back until you switch them on again. Their history stays.",
              no: "Keep on", yes: "Switch off", onYes: () => void setActive(chosen, false),
            }}
          />
        </>
      )}
    </>
  );
}

type Boxes = "name" | "username" | "password";

/** Sends a form. A message from the backend goes under its own box when it has one. */
function useSend() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; field: string | null } | null>(null);

  async function send(request: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await request();
    } catch (problem) {
      noticeLogout(problem);
      setError({ text: messageOf(problem), field: problem instanceof ApiError ? problem.field : null });
    } finally {
      setBusy(false);
    }
  }
  const under = (box: Boxes) => (error?.field === box ? error.text : undefined);
  return { busy, send, under, clear: () => setError(null), general: (...boxes: Boxes[]) => (error && !boxes.includes(error.field as Boxes) ? error.text : null) };
}

function AddForm({ onSaved }: { onSaved: (user: User) => void }) {
  const [form, setForm] = useState({ name: "", username: "", password: "", role: "staff" as Role });
  const [tried, setTried] = useState(false);
  const { busy, send, under, clear, general } = useSend();
  const set = (field: keyof typeof form) => (value: string) => { clear(); setForm((f) => ({ ...f, [field]: value })); };
  const wrong = { name: checkName(form.name), username: checkUsername(form.username), password: checkPassword(form.password) };

  function submit() {
    setTried(true);
    if (Object.values(wrong).some(Boolean)) return;
    void send(async () => onSaved(await api<User>("/api/users", "POST", form)));
  }

  return (
    <Form ownMessages onSubmit={submit} error={general("name", "username", "password")} submitLabel={busy ? "Adding..." : "Add user"} disabled={busy}>
      <TextField label="Name" value={form.name} onValue={set("name")} maxLength={80} error={(tried && wrong.name) || under("name")} />
      <TextField
        label="Username" value={form.username} onValue={set("username")} autoCapitalize="none" spellCheck={false}
        error={(tried && wrong.username) || under("username")}
      />
      <PasswordField
        label="Password (at least 10 characters)" value={form.password} onValue={set("password")} autoComplete="new-password"
        error={(tried && wrong.password) || under("password")}
      />
      <SelectField label="Role" value={form.role} onValue={set("role")} options={ROLE_OPTIONS} />
      <p className="text-[13px] text-muted-foreground">Admins can also add users and see Log Activity.</p>
    </Form>
  );
}

function EditForm({ user, isMe, onSaved }: { user: User; isMe: boolean; onSaved: (user: User) => void }) {
  // As it was when this opened. Only what is edited here is sent.
  const [before] = useState(user);
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState<string>(user.role);
  const [tried, setTried] = useState(false);
  const { busy, send, under, clear, general } = useSend();

  function submit() {
    setTried(true);
    if (checkName(name)) return;
    void send(async () => onSaved(await api<User>(`/api/users/${user.id}`, "PUT", {
      name: name.trim() === before.name ? undefined : name, role: role === before.role ? undefined : role,
    })));
  }

  return (
    <Form ownMessages onSubmit={submit} error={general("name")} submitLabel={busy ? "Saving..." : "Save"} disabled={busy}>
      <TextField label="Name" value={name} onValue={(value) => { clear(); setName(value); }} maxLength={80} error={(tried && checkName(name)) || under("name")} />
      {isMe || user.demo
        ? <p className="text-[13px] text-muted-foreground">{isMe ? "Another admin can change your role." : "The demo account always stays staff, and it can only look."}</p>
        : <SelectField label="Role" value={role} onValue={(value) => { clear(); setRole(value); }} options={ROLE_OPTIONS} />}
    </Form>
  );
}

function NewPasswordForm({ user, onSaved }: { user: User; onSaved: () => void }) {
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, send, under, clear, general } = useSend();

  function submit() {
    setTried(true);
    if (checkPassword(password)) return;
    void send(async () => { await api(`/api/users/${user.id}/password`, "PUT", { password }); onSaved(); });
  }

  return (
    <Form ownMessages onSubmit={submit} error={general("password")} submitLabel={busy ? "Saving..." : "Save new password"} disabled={busy}>
      <PasswordField
        label="New password (at least 10 characters)" value={password} onValue={(value) => { clear(); setPassword(value); }} autoComplete="new-password"
        error={(tried && checkPassword(password)) || under("password")}
      />
    </Form>
  );
}
