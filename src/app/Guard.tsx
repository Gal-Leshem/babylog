import { Component, type ComponentChildren, Fragment } from 'preact';
import { engine } from './state';

/** Errors closer together than this are one burst: at most GUARD_TRIES fresh starts, then a rest of this long before another. */
const BURST_MS = 10_000;
const GUARD_TRIES = 3;

/**
 * (owner bug, 22 Dec 2026) One error while a screen was being drawn (for example in the redraw after a sync) left Preact's tree
 * half changed: from then on the tab bar took taps but the screen and the lit tab stayed as they were until the app was closed.
 * A guard keeps such an error inside the part it wraps: the part is built again from nothing, at once, and the error is kept
 * in the sync log. A part that fails again and again is left empty for a moment and then tried again; the rest keeps working.
 */
export class Guard extends Component<{ name: string; children: ComponentChildren }, { n: number; resting: boolean }> {
  override state = { n: 0, resting: false };
  private tries = 0;
  private lastAt = -Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined;

  override componentDidCatch(error: unknown): void {
    const now = Date.now();
    if (now - this.lastAt > BURST_MS) this.tries = 0;
    this.lastAt = now;
    if (++this.tries === 1) engine.noteCrash(this.props.name, error);
    // emptied first and built again a moment later: Preact hands an error met while a guard is recovering to the guard above it,
    // so building again at once let a second failure take the whole app
    this.setState({ resting: true });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.setState((s) => ({ n: s.n + 1, resting: false })), this.tries > GUARD_TRIES ? BURST_MS + 1 : 0);
  }

  override componentWillUnmount(): void {
    clearTimeout(this.timer);
  }

  override render() {
    return this.state.resting ? null : <Fragment key={this.state.n}>{this.props.children}</Fragment>;
  }
}
