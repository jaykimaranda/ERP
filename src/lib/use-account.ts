import { useSyncExternalStore } from "react";
import { CHECKING, currentSession, onSessionChange, type Account, type Session } from "@/lib/accounts";

export const useSession = (): Session => useSyncExternalStore(onSessionChange, currentSession, () => CHECKING);

/** The logged in person, or null. */
export function useAccount(): Account | null {
  const session = useSession();
  return session.status === "in" ? session.account : null;
}

export const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
