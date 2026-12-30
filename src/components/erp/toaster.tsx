"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Toast } from "@base-ui/react/toast";
import { buttonVariants } from "@/components/ui/button";

/** Short messages that confirm a change. They sit above the bottom bar and above the buttons of a panel. */
export function Toaster({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider limit={1} timeout={7000}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-60 mx-auto max-w-96 outline-none">
          <Messages />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function Messages() {
  const { toasts, close } = Toast.useToastManager();
  const pathname = usePathname();

  // A message belongs to the page it came from, and could cover buttons on the next one.
  useEffect(() => { close(); }, [pathname, close]);

  return toasts.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      className="absolute inset-x-0 bottom-0 flex items-center gap-3 rounded-lg bg-primary py-2 pr-2 pl-4 text-sm text-primary-foreground shadow-lg transition-[translate,opacity] duration-200 ease-out data-ending-style:opacity-0 data-limited:opacity-0 data-starting-style:translate-y-3 data-starting-style:opacity-0"
    >
      <div className="min-w-0 flex-1 py-1">
        <Toast.Title className="font-medium" />
        <Toast.Description className="tabular-nums opacity-85" />
      </div>
      <Toast.Action className={buttonVariants({ variant: "secondary", className: "shrink-0" })} />
    </Toast.Root>
  ));
}
