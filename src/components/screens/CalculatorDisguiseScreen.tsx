import { ArrowLeft } from 'lucide-react';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_CONFIG } from '@/constants/config';
import { STORAGE_KEYS } from '@/constants/storage';
import { useDisguiseStore } from '@/stores/disguise.store';
import {
  applyPercent,
  calculateResult,
  type CalculatorOperation,
  clearCalculator,
  inputDecimal,
  inputDigit,
  inputOperation,
  toggleSign,
} from '@/utils/calculator.utils';
import { hashPin } from '@/utils/pin.utils';

type CalculatorKey =
  | { kind: 'digit'; value: string }
  | { kind: 'decimal' }
  | { kind: 'operation'; value: CalculatorOperation }
  | { kind: 'equals' }
  | { kind: 'clear' }
  | { kind: 'negate' }
  | { kind: 'percent' };

const KEY_ROWS: CalculatorKey[][] = [
  [{ kind: 'clear' }, { kind: 'negate' }, { kind: 'percent' }, { kind: 'operation', value: '÷' }],
  [
    { kind: 'digit', value: '7' },
    { kind: 'digit', value: '8' },
    { kind: 'digit', value: '9' },
    { kind: 'operation', value: '×' },
  ],
  [
    { kind: 'digit', value: '4' },
    { kind: 'digit', value: '5' },
    { kind: 'digit', value: '6' },
    { kind: 'operation', value: '-' },
  ],
  [
    { kind: 'digit', value: '1' },
    { kind: 'digit', value: '2' },
    { kind: 'digit', value: '3' },
    { kind: 'operation', value: '+' },
  ],
];

function keyLabel(key: CalculatorKey): string {
  switch (key.kind) {
    case 'digit':
      return key.value;
    case 'decimal':
      return '.';
    case 'operation':
      return key.value;
    case 'equals':
      return '=';
    case 'clear':
      return 'C';
    case 'negate':
      return '±';
    case 'percent':
      return '%';
  }
}

interface CalculatorDisguiseScreenProps {
  onUnlocked: () => void;
  onBack?: () => void;
}

export function CalculatorDisguiseScreen({
  onUnlocked,
  onBack,
}: CalculatorDisguiseScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const unlock = useDisguiseStore((s) => s.unlock);
  const state = useDisguiseStore((s) => s.calculatorState);
  const setState = useDisguiseStore((s) => s.setCalculatorState);
  const [pinBuffer, setPinBuffer] = useState('');

  function pushPinDigit(digit: string): void {
    setPinBuffer((prev) => (prev + digit).slice(-APP_CONFIG.DISGUISE_PIN_LENGTH));
  }

  async function handleEquals(): Promise<void> {
    if (pinBuffer.length === APP_CONFIG.DISGUISE_PIN_LENGTH) {
      let storedHash: string | null = null;
      try {
        storedHash = localStorage.getItem(STORAGE_KEYS.DISGUISE_PIN_HASH);
      } catch {
        storedHash = null;
      }
      const targetHash = storedHash ?? (await hashPin('1234'));
      const enteredHash = await hashPin(pinBuffer);
      if (enteredHash === targetHash) {
        setPinBuffer('');
        unlock();
        onUnlocked();
        return;
      }
    }
    setPinBuffer('');
    setState((prev) => calculateResult(prev));
  }

  function handleKey(key: CalculatorKey): void {
    switch (key.kind) {
      case 'digit':
        pushPinDigit(key.value);
        setState((prev) => inputDigit(prev, key.value));
        break;
      case 'decimal':
        setPinBuffer('');
        setState((prev) => inputDecimal(prev));
        break;
      case 'clear':
        setPinBuffer('');
        setState(clearCalculator());
        break;
      case 'negate':
        setPinBuffer('');
        setState((prev) => toggleSign(prev));
        break;
      case 'percent':
        setPinBuffer('');
        setState((prev) => applyPercent(prev));
        break;
      case 'operation':
        setPinBuffer('');
        setState((prev) => inputOperation(prev, key.value));
        break;
      case 'equals':
        void handleEquals();
        break;
    }
  }

  return (
    <div
      data-testid="calculator-disguise"
      className="mx-auto flex min-h-[75vh] w-full max-w-sm flex-col justify-end rounded-3xl bg-black p-6 text-white shadow-2xl"
    >
      <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-400">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              data-testid="calculator-back-btn"
              className="flex items-center gap-1 rounded-lg bg-zinc-900 px-2 py-1 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('common.back')}
            </button>
          )}
          <span>{t('common.calculator')}</span>
        </div>
        <span>Enter PIN + = to unlock</span>
      </div>
      <div className="mb-6 flex min-h-[88px] items-end justify-end overflow-hidden px-2">
        <span
          data-testid="calculator-display"
          className="text-5xl font-light tracking-tight tabular-nums"
        >
          {state.display}
        </span>
      </div>

      <div className="space-y-3">
        {KEY_ROWS.map((row, rowIdx) => (
          <div key={rowIdx} className="grid grid-cols-4 gap-3">
            {row.map((key, colIdx) => {
              const isOp = key.kind === 'operation';
              const isUtility =
                key.kind === 'clear' || key.kind === 'negate' || key.kind === 'percent';
              return (
                <button
                  key={colIdx}
                  type="button"
                  onClick={() => handleKey(key)}
                  className={`flex h-16 items-center justify-center rounded-full text-2xl font-medium transition active:scale-95 cursor-pointer ${
                    isOp
                      ? 'bg-[#FA8C16] text-white'
                      : isUtility
                        ? 'bg-zinc-400 text-black'
                        : 'bg-zinc-800 text-white hover:bg-zinc-700'
                  }`}
                >
                  {keyLabel(key)}
                </button>
              );
            })}
          </div>
        ))}

        <div className="grid grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => handleKey({ kind: 'digit', value: '0' })}
            className="col-span-2 flex h-16 items-center justify-start rounded-full bg-zinc-800 pl-7 text-2xl font-medium text-white hover:bg-zinc-700 cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => handleKey({ kind: 'decimal' })}
            className="flex h-16 items-center justify-center rounded-full bg-zinc-800 text-2xl font-medium text-white hover:bg-zinc-700 cursor-pointer"
          >
            .
          </button>
          <button
            type="button"
            onClick={() => handleKey({ kind: 'equals' })}
            className="flex h-16 items-center justify-center rounded-full bg-[#FA8C16] text-2xl font-medium text-white cursor-pointer"
          >
            =
          </button>
        </div>
      </div>
    </div>
  );
}
