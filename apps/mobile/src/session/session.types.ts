import type { ReactNode } from "react";

export interface SessionProviderProps {
  children: ReactNode;
}

/** "signed-out": the API refused the session; see session-state.ts. */
export type SessionState = "ready" | "signed-out";
