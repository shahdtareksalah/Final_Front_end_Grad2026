import type { CallAnsweredPayload, CallDeclinedPayload, CallEndedPayload, CallMissedPayload } from '../types/call';

type CallStatusListener = (event: CallAnsweredPayload | CallMissedPayload | CallDeclinedPayload | CallEndedPayload) => void;

const listeners = new Set<CallStatusListener>();

export function emitCallStatusEvent(event: CallAnsweredPayload | CallMissedPayload | CallDeclinedPayload | CallEndedPayload) {
  listeners.forEach((listener) => listener(event));
}

export function subscribeCallStatusEvents(listener: CallStatusListener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
