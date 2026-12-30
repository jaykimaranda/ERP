import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export type Question = {
  title: string;
  text: string;
  /** Leave out when there is nothing to agree to, only something to know. */
  yes?: string;
  no: string;
  destructive?: boolean;
  onYes?: () => void;
};

/** Asks before something that may be a mistake. */
export function Confirm({ open, onClose, question }: { open: boolean; onClose: () => void; question: Question | null }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent showCloseButton={false} role="alertdialog">
        <div className="space-y-1.5">
          <DialogTitle className="leading-snug font-semibold">{question?.title}</DialogTitle>
          <DialogDescription>{question?.text}</DialogDescription>
        </div>
        <div className={question?.yes ? "grid grid-cols-2 gap-2" : "grid"}>
          <Button variant="outline" onClick={onClose}>{question?.no}</Button>
          {question?.yes && (
            <Button
              className={question.destructive ? "bg-destructive text-white hover:bg-destructive/90" : ""}
              // A second click while it closes does nothing.
              onClick={() => { if (open) { onClose(); question.onYes?.(); } }}
            >
              {question.yes}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
