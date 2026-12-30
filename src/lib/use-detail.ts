import { useState } from "react";

/** Remembers which record is open. The id stays while the panel slides away. */
export function useDetail() {
  const [id, setId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  return { id, open, setOpen, select: setId, show: (next: string) => { setId(next); setOpen(true); } };
}
