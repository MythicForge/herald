// Player owns the audio graph; Controllers are remotes (Heat 2 splits them fully).
// Heat 1: a single browser is both. Override with ?role=controller for testing.

const param = new URLSearchParams(location.search).get('role');
export const ROLE = param === 'controller' ? 'controller' : 'player';
export const isPlayer = ROLE === 'player';
