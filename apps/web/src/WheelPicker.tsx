import { useEffect, useLayoutEffect, useRef } from 'react';
import { Stack, Typography } from '@mui/material';
import { vibrate } from './vibrate.ts';

const ITEM_HEIGHT = 40;
const VISIBLE_ITEMS = 5;
const VIEWPORT_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;
const SPACER_HEIGHT = (VIEWPORT_HEIGHT - ITEM_HEIGHT) / 2;

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * One scrolling column (hours, minutes or seconds) of the timer's
 * wheel picker. Native scrolling does the work everywhere: mouse
 * wheel on desktop, touch drag on mobile, with scroll-snap settling
 * the centred item. Controlled: `value` is the selected number,
 * `onChange` fires as the column settles on a new one.
 */
const WheelColumn = ({
  label,
  value,
  max,
  disabled,
  onChange,
  onActivate,
}: {
  label: string;
  value: number;
  max: number;
  disabled: boolean;
  onChange: (value: number) => void;
  /** Fired on Space/Enter while the column has focus. */
  onActivate?: () => void;
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const interactingRef = useRef(false);
  const programmaticRef = useRef(false);
  const settleTimerRef = useRef<number | undefined>(undefined);
  const programmaticTimerRef = useRef<number | undefined>(undefined);

  // Scroll to the (externally) selected value — e.g. a preset chip,
  // or the timer ticking the wheels down — unless the user is
  // actively scrolling this column. Programmatic scrolls are flagged
  // so their scroll events don't echo back as a user `onChange`
  // (which would clear the timer's remaining/finished state and
  // fight the animation, stalling the wheels near the last value).
  useEffect(() => {
    const el = scrollRef.current;
    if (el === null || interactingRef.current) return;
    const target = value * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - target) > 1) {
      programmaticRef.current = true;
      window.clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticRef.current = false;
      }, 400);
      el.scrollTo({ top: target, behavior: 'smooth' });
    }
  }, [value]);

  // Initial position before first paint (layout effect, no smooth
  // scroll): with a post-paint effect the wheels would paint at 0
  // and then visibly jump/spin to the selected value on load —
  // e.g. reloading with ?drawer=timer flickered as the drawer
  // opened and the timer wheels spun into place.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el !== null) el.scrollTop = value * ITEM_HEIGHT;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => {
    window.clearTimeout(settleTimerRef.current);
    window.clearTimeout(programmaticTimerRef.current);
  }, []);

  const handleScroll = (): void => {
    const el = scrollRef.current;
    if (el === null || disabled) return;
    if (programmaticRef.current) {
      // Echo of our own scrollTo: extend the flag until it settles,
      // but don't report it as a user change.
      window.clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticRef.current = false;
      }, 400);
      return;
    }
    interactingRef.current = true;
    window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      interactingRef.current = false;
    }, 180);
    const index = Math.round(el.scrollTop / ITEM_HEIGHT);
    const clamped = Math.min(max, Math.max(0, index));
    if (clamped !== value) {
      vibrate(5);
      onChange(clamped);
    }
  };

  const values = Array.from({ length: max + 1 }, (_, index) => index);

  return (
    <Stack spacing={0.5} sx={{ flexGrow: 1, minWidth: 0, alignItems: 'center' }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Stack
        ref={scrollRef}
        tabIndex={0}
        role="listbox"
        aria-label={label}
        onScroll={handleScroll}
        onKeyDown={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            onActivate?.();
          }
        }}
        sx={{
          height: VIEWPORT_HEIGHT,
          width: '100%',
          overflowY: 'auto',
          overflowX: 'hidden',
          scrollSnapType: 'y mandatory',
          overscrollBehavior: 'contain',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
          border: 1,
          borderColor: 'divider',
          borderRadius: 2,
          bgcolor: 'action.hover',
          opacity: disabled ? 0.5 : 1,
          pointerEvents: disabled ? 'none' : 'auto',
          maskImage:
            'linear-gradient(to bottom, transparent, black 20%, black 80%, transparent)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent, black 20%, black 80%, transparent)',
        }}
      >
        <div style={{ height: SPACER_HEIGHT, flexShrink: 0 }} />
        {values.map((item) => (
          <Typography
            key={item}
            role="option"
            aria-selected={item === value}
            align="center"
            sx={{
              height: ITEM_HEIGHT,
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              scrollSnapAlign: 'center',
              fontFamily: '"JetBrains Mono", monospace',
              fontVariantNumeric: 'tabular-nums',
              fontSize: item === value ? '1.35rem' : '1rem',
              fontWeight: item === value ? 700 : 400,
              color: item === value ? 'text.primary' : 'text.secondary',
              transition: 'font-size 120ms ease, color 120ms ease',
            }}
          >
            {pad(item)}
          </Typography>
        ))}
        <div style={{ height: SPACER_HEIGHT, flexShrink: 0 }} />
      </Stack>
    </Stack>
  );
};

export default WheelColumn;
