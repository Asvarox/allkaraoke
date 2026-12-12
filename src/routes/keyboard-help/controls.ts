/**
 * Control descriptors for the "mirrored" remote-mic keyboard.
 *
 * A screen that opts into mirroring (via the `Nav.*` wrappers) describes each of its
 * navigable controls with one of these descriptors. The descriptor is derived from the
 * same props that render the on-screen control, so the phone and the screen cannot drift
 * (single source of truth) — the one exception is `label`, which a screen may override
 * with a shorter `remoteLabel` since the phone has much less horizontal room than a menu.
 *
 * The `type` discriminant is exhaustively handled on the phone via `assertNever`, so adding
 * a new control type here without a matching remote renderer fails the TypeScript build.
 */

import type { remoteButtonIcons } from '~/routes/keyboard-help/remote-button-icons';

/** Fields injected by `useKeyboardNav` (not provided by the screen author). */
interface ControlMeta {
  name: string;
  disabled?: boolean;
}

/** Marks a button's semantic role so the remote can add a visual cue (e.g. a leading back arrow). */
export type ButtonVariant = 'back';

/**
 * Names of the icons the remote knows how to draw on the RIGHT of a mirrored button. The host
 * references one by name (the icon glyph itself lives on the phone, see `remoteButtonIcons` in
 * `remote-button-icons.ts` — the single source of truth this type is derived from) so nothing but a
 * short string crosses the wire.
 *
 * On a mirrored button the right icon defaults to `'forward'`; a screen may pass another name to
 * override it, or `null` to drop it entirely. The `back` variant ignores this and shows a leading
 * back arrow instead.
 */
export type RemoteButtonIcon = keyof typeof remoteButtonIcons;

/** One choice of a mirrored `select`; options sharing a `group` are listed under it as a sub-header */
export interface RemoteSelectOption {
  value: string;
  label: string;
  group?: string;
}

export type ControlDescriptor =
  | (ControlMeta & { type: 'button'; label: string; variant?: ButtonVariant; icon?: RemoteButtonIcon | null })
  | (ControlMeta & { type: 'switch'; label: string; value: string })
  | (ControlMeta & { type: 'checkbox'; label: string; checked: boolean })
  // A free-form text field mirrored to the phone (e.g. renaming a high-score). The phone edits the
  // value locally and streams it back through `serverRpc.input.setControlValue`, which the host
  // routes to the same `onChange` the on-screen input uses — so typing on either device stays in sync.
  | (ControlMeta & { type: 'text'; label: string; value: string; placeholder?: string })
  // The game's global input-lag setting. Rendered on the phone as the SAME numeric stepper the remote
  // settings screen uses, wired straight to `serverRpc.settings.setInputLag` (no per-control value
  // channel needed) so it behaves identically wherever it appears. `value` seeds the stepper's display.
  | (ControlMeta & { type: 'input-lag'; label: string; value: number })
  // A pick from a fixed list (e.g. which past run the history shows), opened on the phone as a menu
  // of its options. The picked `value` goes back through `serverRpc.input.setControlValue`.
  | (ControlMeta & { type: 'select'; label: string; value: string; options: RemoteSelectOption[] });

export type ControlType = ControlDescriptor['type'];

/**
 * What a screen author passes (via the `Nav.*` wrappers). The `name`/`focused`/`disabled`
 * meta fields are added by `useKeyboardNav.register`.
 */
export type ControlInput =
  | { type: 'button'; label: string; variant?: ButtonVariant; icon?: RemoteButtonIcon | null }
  | { type: 'switch'; label: string; value: string }
  | { type: 'checkbox'; label: string; checked: boolean }
  | { type: 'text'; label: string; value: string; placeholder?: string }
  | { type: 'input-lag'; label: string; value: number }
  | { type: 'select'; label: string; value: string; options: RemoteSelectOption[] };

/** Exhaustiveness guard — a compile error here means a control type is unhandled. */
export function assertNever(value: never): never {
  throw new Error(`Unhandled control descriptor: ${JSON.stringify(value)}`);
}

/** Runtime sanity check for a single descriptor (defense in depth for the wire payload). */
export function isValidControl(control: ControlDescriptor): boolean {
  if (!control || typeof control.name !== 'string' || !control.name) return false;
  if (typeof control.label !== 'string') return false;
  switch (control.type) {
    case 'button':
      // `icon` is optional; when present it is either a known name (string) or `null` to disable it.
      return control.icon === undefined || control.icon === null || typeof control.icon === 'string';
    case 'switch':
      return typeof control.value === 'string';
    case 'checkbox':
      return typeof control.checked === 'boolean';
    case 'text':
      // `placeholder` is optional; `value` is the current (possibly empty) text.
      return (
        typeof control.value === 'string' &&
        (control.placeholder === undefined || typeof control.placeholder === 'string')
      );
    case 'input-lag':
      return typeof control.value === 'number';
    case 'select':
      return (
        typeof control.value === 'string' &&
        Array.isArray(control.options) &&
        control.options.every(
          (option) =>
            typeof option?.value === 'string' &&
            typeof option.label === 'string' &&
            (option.group === undefined || typeof option.group === 'string'),
        )
      );
    default:
      return false;
  }
}
