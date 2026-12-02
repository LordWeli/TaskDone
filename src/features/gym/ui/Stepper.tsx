import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MinusIcon, PlusIcon } from '../../../app/icons';

const HOLD_DELAY_MS = 400;
const HOLD_REPEAT_MS = 90;

/** Fires once on press and keeps repeating while held, so 60 kg is not 24 taps. */
function useHoldRepeat(action: () => void) {
  const actionRef = useRef(action);
  const delay = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const repeat = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => {
    actionRef.current = action;
  }, [action]);

  const stop = () => {
    clearTimeout(delay.current);
    clearInterval(repeat.current);
  };
  useEffect(() => stop, []);

  return {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (e.button !== 0 || e.currentTarget.getAttribute('aria-disabled') === 'true') return;
      actionRef.current();
      stop();
      delay.current = setTimeout(() => {
        repeat.current = setInterval(() => actionRef.current(), HOLD_REPEAT_MS);
      }, HOLD_DELAY_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    // Pointer presses already stepped on pointerdown. Keyboard Enter/Space clicks carry detail 0.
    onClick(e: { detail: number }) {
      if (e.detail === 0) actionRef.current();
    },
  };
}

const numberFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

/**
 * Big number with − / + buttons. The number itself is an input, so an exact
 * value can be typed. `onStep` takes a delta and must use a functional update.
 */
export function Stepper({
  label,
  unitLabel,
  value,
  step,
  min = 0,
  max,
  decimals = false,
  onStep,
  onSet,
}: {
  label: string;
  /** Accessible name suffix, e.g. "kilograms". */
  unitLabel: string;
  value: number;
  step: number;
  min?: number;
  max: number;
  decimals?: boolean;
  onStep: (delta: number) => void;
  onSet: (value: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  // aria-disabled, not disabled: a native disabled button would drop keyboard focus at the limit.
  const atMin = value <= min;
  const atMax = value >= max;
  const down = useHoldRepeat(() => {
    if (!atMin) onStep(-step);
  });
  const up = useHoldRepeat(() => {
    if (!atMax) onStep(step);
  });

  const cancelled = useRef(false);
  const commit = () => {
    if (text === null) return;
    // Escape or a cleared field keeps the previous value.
    if (cancelled.current || text.trim() === '') {
      cancelled.current = false;
      setText(null);
      return;
    }
    const parsed = Number(text.replace(',', '.'));
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, decimals ? parsed : Math.round(parsed)));
      onSet(Math.round(clamped * 100) / 100);
    }
    setText(null);
  };

  return (
    <div className="stepper">
      <label className="stepper__label" htmlFor={id}>
        {label}
      </label>
      <div className="stepper__row">
        <button
          type="button"
          className="stepper__button stepper__button--down"
          aria-label={`Decrease ${label.toLowerCase()}`}
          aria-disabled={atMin}
          {...down}
        >
          <MinusIcon size={22} />
        </button>
        <input
          id={id}
          className="stepper__value"
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          enterKeyHint="done"
          autoComplete="off"
          aria-label={`${label} in ${unitLabel}`}
          value={text ?? numberFormat.format(value)}
          onFocus={(e) => {
            setText(String(value));
            requestAnimationFrame(() => e.target.select());
          }}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
        />
        <button
          type="button"
          className="stepper__button stepper__button--up"
          aria-label={`Increase ${label.toLowerCase()}`}
          aria-disabled={atMax}
          {...up}
        >
          <PlusIcon size={22} />
        </button>
      </div>
    </div>
  );
}
