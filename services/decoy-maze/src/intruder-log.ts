// intruder-log.ts — who walked into the maze, and what they tried.
// In-process ring buffer (last 1000). Feeds dashboard decoy-logs view.
// Holds attacker fingerprints only, never user identity.
export interface IntruderEvent { at: string; ip: string; fingerprint: string; path: string; tried: string; }
export class IntruderLog {
  private events: IntruderEvent[] = [];
  readonly capacity: number;
  constructor(capacity: number = 1000) { this.capacity = capacity; }
  log(event: IntruderEvent): void {
    this.events.push(event);
    if (this.events.length > this.capacity) this.events.splice(0, this.events.length - this.capacity);
  }
  all(): readonly IntruderEvent[] { return this.events; }
  get length(): number { return this.events.length; }
}
const defaultLog = new IntruderLog();
export function getDefaultIntruderLog(): IntruderLog { return defaultLog; }
export function logIntruder(event: IntruderEvent): void { defaultLog.log(event); }
