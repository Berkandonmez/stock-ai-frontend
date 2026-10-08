// Native builds retain their existing notification implementation.
export async function disconnectWebPush(): Promise<void> {}
export function getCurrentWebPushToken(): string | null { return null; }
export async function enableWebPush(): Promise<void> {}
export async function restoreWebPush(_userId: number): Promise<void> {}
export async function listenForeground(_userId: number, _isActive: () => boolean): Promise<() => void> { return () => {}; }
const state = { busy: false, enabled: false, message: "" };
export const getPushState = () => state;
export const getServerPushState = () => state;
export function subscribePush(_listener: () => void): () => void { return () => {}; }
