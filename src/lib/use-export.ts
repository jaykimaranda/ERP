import { useState } from "react";
import { Toast } from "@base-ui/react/toast";
import type { Change } from "@/lib/changes";
import { useErp } from "@/lib/store";
import type { ErpData } from "@/lib/types";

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

/** Every download leaves a line in the log first, and then shows a message. */
export function useExport(type: keyof typeof TYPES) {
  const { change, latest } = useErp();
  const toast = Toast.useToastManager();
  const [message, setMessage] = useState<string>();

  return {
    /** The last "Download started" would cover the panel on a small phone. */
    clearMessage: () => { if (message) toast.close(message); },
    /** Returns a message for the person if the file wasn't made. */
    save: async (record: Change, name: (data: ErpData) => string, contents: BlobPart) => {
      const failed = await change(record);
      if (failed) return failed;
      const file = name(latest());
      saveFile(file, contents, TYPES[type]);
      setMessage(toast.add({ title: "Download started", description: file }));
      return null;
    },
  };
}
