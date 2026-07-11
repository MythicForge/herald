import { useSyncExternalStore } from 'react';

// Bind a React component to a slice of the store.
export function useStore(store, selector) {
  return useSyncExternalStore(store.subscribe, () => selector(store.getState()));
}
