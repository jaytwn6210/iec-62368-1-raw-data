import { useEffect, useRef, type ChangeEvent, type CompositionEvent, type HTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type PropsWithChildren } from "react";

export const SEQUENTIAL_INPUT_DELAY_MS = 1000;

export interface SequentialInputProps extends InputHTMLAttributes<HTMLInputElement> {
  autoAdvance?: boolean;
  isValidForAutoAdvance?: (value: string) => boolean;
}

export function SequentialInputGroup({ children, ...props }: PropsWithChildren<HTMLAttributes<HTMLDivElement>>) {
  return <div data-sequential-input-scope="true" {...props}>{children}</div>;
}

export function SequentialInput({
  autoAdvance = true,
  isValidForAutoAdvance,
  onBlur,
  onChange,
  onCompositionEnd,
  onCompositionStart,
  onKeyDown,
  ...props
}: SequentialInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const composingRef = useRef(false);

  function cancelAdvance() {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    timerRef.current = undefined;
  }

  function isValid(input: HTMLInputElement) {
    return input.value.trim() !== ""
      && input.getAttribute("aria-invalid") !== "true"
      && input.checkValidity()
      && (isValidForAutoAdvance?.(input.value) ?? true);
  }

  function moveToNext() {
    const input = inputRef.current;
    const scope = input?.closest<HTMLElement>("[data-sequential-input-scope='true']");
    if (!input || !scope) return;
    const fields = Array.from(scope.querySelectorAll<HTMLInputElement>("input[data-sequential-input='true']")).filter(isEligibleField);
    const next = fields[fields.indexOf(input) + 1];
    if (!next) return;
    next.focus();
    if (next.value !== "") next.select();
  }

  function scheduleAdvance() {
    cancelAdvance();
    const input = inputRef.current;
    if (!autoAdvance || composingRef.current || !input || !isValid(input)) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = undefined;
      const current = inputRef.current;
      if (!current || composingRef.current || document.activeElement !== current || !isValid(current)) return;
      moveToNext();
    }, SEQUENTIAL_INPUT_DELAY_MS);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange?.(event);
    scheduleAdvance();
  }

  function handleCompositionStart(event: CompositionEvent<HTMLInputElement>) {
    composingRef.current = true;
    cancelAdvance();
    onCompositionStart?.(event);
  }

  function handleCompositionEnd(event: CompositionEvent<HTMLInputElement>) {
    composingRef.current = false;
    onCompositionEnd?.(event);
    scheduleAdvance();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    if (event.key === "Tab") {
      cancelAdvance();
      return;
    }
    if (event.key === "Enter") {
      cancelAdvance();
      const input = inputRef.current;
      if (!composingRef.current && input && isValid(input)) {
        event.preventDefault();
        moveToNext();
      }
    }
  }

  useEffect(() => cancelAdvance, []);

  return <input
    {...props}
    className={`input ${props.className ?? ""}`.trim()}
    ref={inputRef}
    data-sequential-input="true"
    onBlur={(event) => { cancelAdvance(); onBlur?.(event); }}
    onChange={handleChange}
    onCompositionStart={handleCompositionStart}
    onCompositionEnd={handleCompositionEnd}
    onKeyDown={handleKeyDown}
  />;
}

function isEligibleField(input: HTMLInputElement) {
  return !input.disabled
    && !input.readOnly
    && input.type !== "hidden"
    && isVisibleField(input);
}

function isVisibleField(input: HTMLInputElement) {
  let element: HTMLElement | null = input;
  while (element) {
    const style = window.getComputedStyle(element);
    if (element.hidden || element.getAttribute("aria-hidden") === "true" || style.display === "none" || style.visibility === "hidden") return false;
    if (element.dataset.sequentialInputScope === "true") break;
    element = element.parentElement;
  }
  return true;
}

export function isDecimalInputValue(value: string) {
  return /^[+-]?(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))$/.test(value.trim());
}
