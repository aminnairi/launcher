import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  const valueRef = useRef(value);
  valueRef.current = value;
  const interactingRef = useRef(false);
  const programmaticRef = useRef(false);
  const settleTimerRef = useRef<number | undefined>(undefined);
  const programmaticTimerRef = useRef<number | undefined>(undefined);
  const dragRef = useRef<{ startY: number; startScrollTop: number; dragged: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  // Scroll to the (externally) selected value — e.g. a preset chip,
  // or the timer ticking the wheels down — unless the user is
  // actively scrolling this column. Programmatic scrolls are flagged
  // so their scroll events don't echo back as a user `onChange`
  // (which would clear the timer's remaining/finished state and
  // fight the animation, stalling the wheels near the last value).
  const scrollToValue = (instant: boolean): void => {
    const el = scrollRef.current;
    if (el === null || interactingRef.current) return;
    const target = valueRef.current * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - target) > 1) {
      programmaticRef.current = true;
      window.clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticRef.current = false;
      }, 400);
      // Smooth scrolling off-screen/while hidden is silently dropped
      // by browsers (e.g. timer finishing with the drawer closed),
      // leaving the column painted on its last visible value (38s)
      // while the state already reads 00. Snap instantly then.
      el.scrollTo({ top: target, behavior: instant ? 'auto' : 'smooth' });
    }
  };

  const isOffscreen = (el: HTMLDivElement): boolean => {
    const rect = el.getBoundingClientRect();
    return (
      rect.right <= 0 ||
      rect.bottom <= 0 ||
      rect.left >= window.innerWidth ||
      rect.top >= window.innerHeight ||
      !(el.checkVisibility?.() ?? true)
    );
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (el === null) return;
    scrollToValue(isOffscreen(el));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Re-sync when the column scrolls back into view (drawer reopened)
  // or the document becomes visible again: any value changes that
  // landed while off-screen/hidden — finishing included — are then
  // reflected instead of staying stuck on the last painted position.
  useEffect(() => {
    const el = scrollRef.current;
    if (el === null) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) scrollToValue(true);
    });
    observer.observe(el);
    const onVisible = (): void => {
      if (!document.hidden) scrollToValue(isOffscreen(el));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While disabled (timer running) the column must not be focusable;
  // blur it if it had focus when disabling kicked in (e.g. Space
  // started the timer from the focused wheel).
  useEffect(() => {
    if (disabled && document.activeElement === scrollRef.current) {
      scrollRef.current?.blur();
    }
  }, [disabled]);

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

  // Mouse drag, like a touchscreen drag: press and move vertically
  // to scroll the column by hand. Touch/pen keep their native
  // scrolling. Snap is suspended mid-drag so it cannot fight the
  // pointer, then settles on release via scroll-snap.
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    const el = scrollRef.current;
    if (el === null || disabled || event.pointerType !== 'mouse' || event.button !== 0) return;
    suppressClickRef.current = false;
    dragRef.current = { startY: event.clientY, startScrollTop: el.scrollTop, dragged: false };
    setDragging(true);
    interactingRef.current = true;
    programmaticRef.current = false;
    window.clearTimeout(programmaticTimerRef.current);
    window.clearTimeout(settleTimerRef.current);
    el.setPointerCapture(event.pointerId);
    el.focus({ preventScroll: true });
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    const el = scrollRef.current;
    const drag = dragRef.current;
    if (el === null || drag === null || disabled) return;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaY) > 4) drag.dragged = true;
    el.scrollTop = drag.startScrollTop - deltaY;
  };

  const endPointerDrag = (event: React.PointerEvent<HTMLDivElement>): void => {
    const el = scrollRef.current;
    if (dragRef.current === null) return;
    suppressClickRef.current = dragRef.current.dragged;
    dragRef.current = null;
    setDragging(false);
    if (el?.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
    // interactingRef is released by handleScroll's settle timer once
    // the final scroll position has been reported.
  };

  const values = Array.from({ length: max + 1 }, (_, index) => index);

  return (
    <Stack spacing={0.5} sx={{ flexGrow: 1, minWidth: 0, alignItems: 'center' }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Stack
        ref={scrollRef}
        tabIndex={disabled ? -1 : 0}
        role="listbox"
        aria-label={label}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointerDrag}
        onPointerCancel={endPointerDrag}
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
          scrollSnapType: dragging ? 'none' : 'y mandatory',
          cursor: disabled ? 'default' : dragging ? 'grabbing' : 'grab',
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
            onClick={() => {
              if (disabled || suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              vibrate(5);
              onChange(item);
            }}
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
