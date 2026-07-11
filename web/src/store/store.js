// Tiny observable store. The ONE rule from the plan: components never touch
// playback state directly — they dispatch actions, they render state.
//
// Heat 1: reducer runs locally, state persists to localStorage.
// Heat 2: swap `dispatch` to forward actions to the server over WebSocket and
//         let broadcast state feed `set()` — components stay identical.

export function createStore(reducer, initial) {
  let state = initial;
  const subs = new Set();

  const getState = () => state;

  const set = (next, action) => {
    if (next === state) return;
    state = next;
    for (const fn of subs) fn(state, action);
  };

  const dispatch = (action) => {
    set(reducer(state, action), action);
    return action;
  };

  // useSyncExternalStore passes a bare callback; we ignore the extra args.
  const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

  return { getState, dispatch, subscribe, set };
}
