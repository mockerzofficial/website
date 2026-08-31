"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// True only once the client has mounted — lets components relying on
// client-persisted state (e.g. zustand/persist reading localStorage) avoid
// an SSR/CSR markup mismatch without a useEffect+setState "isMounted" flag.
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
