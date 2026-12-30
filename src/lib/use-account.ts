import { useSyncExternalStore } from "react";
import { currentAccount, onAccountChange, type Account } from "@/lib/accounts";

/** The logged in person. Null means nobody, undefined means the browser has not been checked yet. */
export const useAccount = (): Account | null | undefined =>
  useSyncExternalStore<Account | null | undefined>(onAccountChange, currentAccount, () => undefined);

export const initials = (name: string) => name.split(" ").map((part) => part[0]).join("").slice(0, 2);
