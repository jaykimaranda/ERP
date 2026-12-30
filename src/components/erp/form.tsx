"use client";

import { createContext, useContext, useId, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import { Confirm } from "@/components/erp/confirm";
import { InfoTip } from "@/components/erp/info-tip";
import { useSaving } from "@/lib/store";
import { Dropdown, SuggestInput, type Option } from "@/components/erp/dropdown";
import { sameChoice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Tells the dialog that something was picked, because a dropdown does not send a change event. */
const Changed = createContext(() => {});
/** False while the dialog slides away after saving, when a second click could still land. */
const Open = createContext(true);

export function FormDialog({
  open, onOpenChange, title, description, children, guard,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  /** Asks before closing when something was typed and not saved. */
  guard?: boolean;
}) {
  const [typed, setTyped] = useState(false);
  const [asking, setAsking] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setTyped(false);
    setAsking(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (!next && guard && typed ? setAsking(true) : onOpenChange(next))}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="gap-1.5 pr-10">
          <DialogTitle className="font-semibold">{title}</DialogTitle>
          <DialogDescription className="text-[13px]">{description}</DialogDescription>
        </DialogHeader>
        <Open value={open}><Changed value={() => setTyped(true)}><div onChange={() => setTyped(true)}>{children}</div></Changed></Open>
        <Confirm
          open={asking}
          onClose={() => setAsking(false)}
          question={{
            title: "Close without saving?", text: "What you typed will be lost.",
            no: "Keep editing", yes: "Close", onYes: () => onOpenChange(false),
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** The body of a form. `error` is the rule that stopped it from saving. */
export function Form({
  onSubmit, error, submitLabel, children, ownMessages, disabled,
}: {
  onSubmit: () => void;
  error?: string | null;
  submitLabel: string;
  children: ReactNode;
  /** Shows our messages under the boxes instead of the browser's. */
  ownMessages?: boolean;
  disabled?: boolean;
}) {
  const saving = useSaving();
  const open = useContext(Open);
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!open || saving) return;
    const form = event.currentTarget;
    onSubmit();
    requestAnimationFrame(() => form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  }
  return (
    <form onSubmit={handleSubmit} noValidate={ownMessages} className="space-y-4">
      {children}
      {error && <p role="alert" className="animate-enter text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={disabled || saving}>{saving ? "Saving..." : submitLabel}</Button>
    </form>
  );
}

function Field({ id, label, className, error, tip, children }: { id: string; label: string; className?: string; error?: string; tip?: string; children: ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id} className="text-[13px]">{label}</Label>
        {tip && <InfoTip about={label}>{tip}</InfoTip>}
      </div>
      {children}
      {error && <p id={`${id}-error`} role="alert" className="animate-enter text-[13px] text-destructive">{error}</p>}
    </div>
  );
}

type Shared = { label: string; className?: string; onValue: (value: string) => void };

export function TextField({ label, className, onValue, error, tip, ...props }: Shared & { error?: string; /** Explains the label. */ tip?: string } & Omit<ComponentProps<"input">, "onChange">) {
  const id = useId();
  return (
    <Field id={id} label={label} className={className} error={error} tip={tip}>
      <Input
        id={id} autoComplete="off" onChange={(e) => onValue(e.target.value)}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...props}
      />
    </Field>
  );
}

/** Hidden while typing, with a button to show it. */
export function PasswordField({ label, className, onValue, error, ...props }: Shared & { error?: string } & Omit<ComponentProps<"input">, "onChange" | "type">) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <Field id={id} label={label} className={className} error={error}>
      <div className="relative">
        <Input
          id={id} type={visible ? "text" : "password"} autoCapitalize="none" spellCheck={false} className="pr-11 md:pr-9"
          onChange={(e) => onValue(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...props}
        />
        <Button
          type="button" variant="ghost" size="icon-sm" aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 my-auto text-muted-foreground"
          onMouseDown={(e) => e.preventDefault()} onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </div>
    </Field>
  );
}

/** Accepts cents, and tidies 12.5 into 12.50 when you leave the field. */
export function MoneyField({ value, onValue, ...props }: ComponentProps<typeof TextField> & { value: string }) {
  function tidy() {
    if (/^\d+(\.\d{0,2})?$/.test(value.trim())) onValue(toMoneyText(Number(value)));
  }
  return <TextField inputMode="decimal" placeholder="0.00" value={value} onValue={onValue} onBlur={tidy} {...props} />;
}

export const toMoneyText = (amount: number) => amount.toFixed(2);

/** Pick one from a list. */
export function SelectField({ label, className, onValue, ...props }: Shared & { value: string; options: Option[]; placeholder?: string }) {
  const id = useId();
  const changed = useContext(Changed);
  return (
    <Field id={id} label={label} className={className}>
      <Dropdown id={id} className="w-full" onValue={(next) => { changed(); onValue(next); }} {...props} />
    </Field>
  );
}

/** Pick one from a list, or add one that is missing. */
export function ChoiceField({ label, className, value, onValue, options }: Shared & { value: string; options: string[] }) {
  const id = useId();
  const noun = label.toLowerCase();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [before, setBefore] = useState(value);
  const changed = useContext(Changed);

  function start() {
    setBefore(value);
    setText("");
    setAdding(true);
  }

  // An empty box keeps the earlier choice, so nothing is lost by opening it.
  function type(next: string) {
    setText(next);
    onValue(sameChoice(next, options) || before);
  }

  function cancel() {
    onValue(before);
    setAdding(false);
  }

  return (
    <Field id={id} label={label} className={className}>
      {adding ? (
        <div className="relative">
          <Input
            id={id} autoFocus autoComplete="off" className="pr-11 md:pr-9" placeholder="New..."
            value={text} onChange={(e) => type(e.target.value)}
            onBlur={() => options.includes(value) || !text.trim() ? setAdding(false) : undefined}
          />
          <Button
            type="button" variant="ghost" size="icon-sm" aria-label={`Back to the ${noun} list`}
            className="absolute inset-y-0 right-0 my-auto text-muted-foreground"
            onMouseDown={(e) => e.preventDefault()} onClick={cancel}
          >
            <X />
          </Button>
        </div>
      ) : (
        <Dropdown
          id={id} className="w-full" placeholder="Select..." value={value} onValue={(next) => { changed(); onValue(next); }}
          options={[...new Set([...options, value])].filter(Boolean).map((o) => ({ value: o, label: o }))}
          add={{ label: "Add new", onSelect: start }}
        />
      )}
    </Field>
  );
}

/** Type anything, or pick something used before. */
export function SuggestField({ label, className, onValue, ...props }: Shared & { value: string; suggestions: string[] }) {
  const id = useId();
  const changed = useContext(Changed);
  return (
    <Field id={id} label={label} className={className}>
      <SuggestInput id={id} onValue={(next) => { changed(); onValue(next); }} {...props} />
    </Field>
  );
}

/** Reads 1250.50 and 1,250.50. Anything else, such as $25 or 1e5, becomes NaN, which the rules reject. */
export function toNumber(text: string) {
  const clean = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text.trim()) ? text.replaceAll(",", "") : text;
  return /^-?(\d+\.?\d*|\.\d+)$/.test(clean.trim()) ? Number(clean) : NaN;
}
