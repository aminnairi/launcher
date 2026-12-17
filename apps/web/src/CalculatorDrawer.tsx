import { useState } from 'react';
import { Button, Drawer, IconButton, Stack, Typography } from '@mui/material';
import Close from '@mui/icons-material/Close';
import Backspace from '@mui/icons-material/Backspace';
import { vibrate } from './vibrate.ts';
import { useRemountOnOpen } from './useRemountOnOpen.ts';

type Operator = '+' | '-' | '×' | '÷';

const applyOperator = (a: number, b: number, operator: Operator): number => {
  switch (operator) {
    case '+': return a + b;
    case '-': return a - b;
    case '×': return a * b;
    case '÷': return b === 0 ? Number.NaN : a / b;
  }
};

const format = (value: number): string => {
  if (Number.isNaN(value)) return 'Error';
  if (!Number.isFinite(value)) return 'Error';
  const rounded = Math.round(value * 1e10) / 1e10;
  return String(rounded);
};

/**
 * Bottom drawer with a basic four-function calculator, opened with `C`
 * or from the System folder. Arithmetic is applied operator-by-operator
 * (no expression evaluation), so chained operations compute left-to-right:
 * `2 + 3 × 4 =` gives `20`.
 */
const CalculatorDrawer = ({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) => {
  const mountKey = useRemountOnOpen(open);
  const [display, setDisplay] = useState('0');
  const [accumulator, setAccumulator] = useState<number | null>(null);
  const [operator, setOperator] = useState<Operator | null>(null);
  const [awaitingOperand, setAwaitingOperand] = useState(false);

  const clear = (): void => {
    setDisplay('0');
    setAccumulator(null);
    setOperator(null);
    setAwaitingOperand(false);
  };

  const inputDigit = (digit: string): void => {
    if (display === 'Error' || awaitingOperand) {
      setDisplay(digit);
      setAwaitingOperand(false);
    } else {
      setDisplay(display === '0' || display === '-0' ? (display.startsWith('-') ? `-${digit}` : digit) : display + digit);
    }
  };

  const inputDecimal = (): void => {
    if (display === 'Error' || awaitingOperand) {
      setDisplay('0.');
      setAwaitingOperand(false);
    } else if (!display.includes('.')) {
      setDisplay(`${display}.`);
    }
  };

  const toggleSign = (): void => {
    if (display === 'Error' || display === '0') return;
    setDisplay(display.startsWith('-') ? display.slice(1) : `-${display}`);
  };

  const percent = (): void => {
    if (display === 'Error') return;
    setDisplay(format(Number(display) / 100));
  };

  const backspace = (): void => {
    if (display === 'Error' || awaitingOperand) { clear(); return; }
    const next = display.slice(0, -1);
    setDisplay(next === '' || next === '-' ? '0' : next);
  };

  const chooseOperator = (next: Operator): void => {
    const value = Number(display);
    if (Number.isNaN(value)) { clear(); return; }
    if (accumulator !== null && operator !== null && !awaitingOperand) {
      const result = applyOperator(accumulator, value, operator);
      setAccumulator(result);
      setDisplay(format(result));
    } else {
      setAccumulator(value);
    }
    setOperator(next);
    setAwaitingOperand(true);
  };

  const calculate = (): void => {
    if (accumulator === null || operator === null) return;
    const result = applyOperator(accumulator, Number(display), operator);
    setDisplay(format(result));
    setAccumulator(null);
    setOperator(null);
    setAwaitingOperand(true);
  };

  const keys: Array<{ label: string; action: () => void; ariaLabel?: string; variant?: 'text' | 'outlined' | 'contained'; color?: 'inherit' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning' }> = [
    { label: 'AC', action: clear, ariaLabel: 'Clear all', color: 'error' },
    { label: '±', action: toggleSign, ariaLabel: 'Toggle sign' },
    { label: '%', action: percent, ariaLabel: 'Percent' },
    { label: '÷', action: () => chooseOperator('÷'), ariaLabel: 'Divide', color: 'primary' },
    { label: '7', action: () => inputDigit('7') },
    { label: '8', action: () => inputDigit('8') },
    { label: '9', action: () => inputDigit('9') },
    { label: '×', action: () => chooseOperator('×'), ariaLabel: 'Multiply', color: 'primary' },
    { label: '4', action: () => inputDigit('4') },
    { label: '5', action: () => inputDigit('5') },
    { label: '6', action: () => inputDigit('6') },
    { label: '-', action: () => chooseOperator('-'), ariaLabel: 'Subtract', color: 'primary' },
    { label: '1', action: () => inputDigit('1') },
    { label: '2', action: () => inputDigit('2') },
    { label: '3', action: () => inputDigit('3') },
    { label: '+', action: () => chooseOperator('+'), ariaLabel: 'Add', color: 'primary' },
    { label: '0', action: () => inputDigit('0') },
    { label: '.', action: inputDecimal, ariaLabel: 'Decimal point' },
    { label: '⌫', action: backspace, ariaLabel: 'Backspace' },
    { label: '=', action: calculate, ariaLabel: 'Equals', variant: 'contained', color: 'primary' },
  ];

  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{
        backdrop: {
          sx: { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' },
        },
        paper: { sx: { bgcolor: 'background.paper' } },
      }}
      aria-label="Calculator"
    >
      <Stack key={mountKey} sx={{ alignItems: 'center', py: 2, px: 2 }} spacing={1.5}>
        <Stack
          direction="row"
          sx={{ width: '100%', maxWidth: 360, alignItems: 'center' }}
        >
          <Typography variant="h6" component="h2" sx={{ flexGrow: 1, fontFamily: '"JetBrains Mono", monospace' }}>
            Calculator
          </Typography>
          <IconButton
            onClick={() => { vibrate(); onClose(); }}
            aria-label="Close calculator"
          >
            <Close />
          </IconButton>
        </Stack>
        <Typography
          variant="h3"
          aria-live="polite"
          sx={{
            width: '100%',
            maxWidth: 360,
            textAlign: 'right',
            fontFamily: '"JetBrains Mono", monospace',
            overflowX: 'auto',
            flexWrap: 'nowrap',
          }}
        >
          {display}
        </Typography>
        <Stack sx={{ width: '100%', maxWidth: 360, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1 }}>
          {keys.map((key) => (
            <Button
              key={key.label}
              variant={key.variant ?? 'outlined'}
              color={key.color ?? 'inherit'}
              onClick={() => { vibrate(); key.action(); }}
              aria-label={key.ariaLabel ?? key.label}
              sx={{ py: 1.5, fontSize: '1.05rem', fontFamily: '"JetBrains Mono", monospace', minWidth: 0 }}
            >
              {key.label === '⌫' ? <Backspace fontSize="small" /> : key.label}
            </Button>
          ))}
        </Stack>
        {accumulator !== null && operator !== null && (
          <Typography color="text.secondary" sx={{ fontFamily: '"JetBrains Mono", monospace' }}>
            {format(accumulator)} {operator}
          </Typography>
        )}
      </Stack>
    </Drawer>
  );
};

export default CalculatorDrawer;
