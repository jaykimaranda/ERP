import { useState } from "react";
import { Toast } from "@base-ui/react/toast";
import { recordExport } from "@/lib/erp";
import { useErp } from "@/lib/store";

const TYPES = { csv: "text/csv;charset=utf-8", zip: "application/zip" };

function saveFile(name: string, contents: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some phones read the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Every download leaves a line in the log and shows a message. */
export function useExport(type: keyof typeof TYPES) {
  const { change } = useErp();
  const toast = Toast.useToastManager();
  const [message, setMessage] = useState<string>();

  return {
    /** The last "Download started" would cover the panel on a small phone. */
    clearMessage: () => { if (message) toast.close(message); },
    save: (name: string, contents: BlobPart, summary: string) => {
      saveFile(name, contents, TYPES[type]);
      change((d) => recordExport(d, name, summary));
      setMessage(toast.add({ title: "Download started", description: name }));
    },
  };
}
