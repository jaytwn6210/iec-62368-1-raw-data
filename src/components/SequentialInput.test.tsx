// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SEQUENTIAL_INPUT_DELAY_MS, SequentialInput, SequentialInputGroup, SequentialSelect, isDecimalInputValue } from "./SequentialInput";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Fields() {
  return <SequentialInputGroup>
    <SequentialInput aria-label="first" />
    <SequentialInput aria-label="readonly" readOnly />
    <SequentialInput aria-label="disabled" disabled />
    <span style={{ display: "none" }}><SequentialInput aria-label="hidden" /></span>
    <SequentialInput aria-label="next" defaultValue="existing" />
    <SequentialInput aria-label="last" />
  </SequentialInputGroup>;
}

describe("SequentialInput", () => {
  it("marks controlled blank values for test-data highlighting and clears the mark after entry", () => {
    const { rerender } = render(<SequentialInput aria-label="entry" value="" readOnly />);
    expect(screen.getByRole("textbox", { name: "entry" }).getAttribute("data-entry-empty")).toBe("true");
    rerender(<SequentialInput aria-label="entry" value="  " readOnly />);
    expect(screen.getByRole("textbox", { name: "entry" }).getAttribute("data-entry-empty")).toBe("true");
    rerender(<SequentialInput aria-label="entry" value="0" readOnly />);
    expect(screen.getByRole("textbox", { name: "entry" }).getAttribute("data-entry-empty")).toBe("false");
  });

  it("advances after 1000 ms, skips unavailable fields and selects existing content", () => {
    vi.useFakeTimers();
    render(<Fields />);
    const first = screen.getByLabelText("first");
    const next = screen.getByLabelText("next") as HTMLInputElement;
    first.focus();
    fireEvent.change(first, { target: { value: "A" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS - 1);
    expect(document.activeElement).toBe(first);
    vi.advanceTimersByTime(1);
    expect(document.activeElement).toBe(next);
    expect(next.selectionStart).toBe(0);
    expect(next.selectionEnd).toBe(next.value.length);
  });

  it("restarts the timer and cancels it after manual field switching", () => {
    vi.useFakeTimers();
    render(<Fields />);
    const first = screen.getByLabelText("first");
    const last = screen.getByLabelText("last");
    first.focus();
    fireEvent.change(first, { target: { value: "A" } });
    vi.advanceTimersByTime(700);
    fireEvent.change(first, { target: { value: "AB" } });
    vi.advanceTimersByTime(700);
    expect(document.activeElement).toBe(first);
    last.focus();
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(last);
  });

  it("does not advance for empty, invalid or composing input", () => {
    vi.useFakeTimers();
    render(<SequentialInputGroup>
      <SequentialInput aria-label="value" aria-invalid="true" />
      <SequentialInput aria-label="next" />
    </SequentialInputGroup>);
    const value = screen.getByLabelText("value");
    value.focus();
    fireEvent.change(value, { target: { value: "" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    fireEvent.change(value, { target: { value: "invalid" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(value);

    value.setAttribute("aria-invalid", "false");
    fireEvent.compositionStart(value);
    fireEvent.change(value, { target: { value: "中文" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(value);
    fireEvent.compositionEnd(value);
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(screen.getByLabelText("next"));
  });

  it("supports Enter and leaves Tab navigation to the browser", () => {
    vi.useFakeTimers();
    render(<SequentialInputGroup>
      <SequentialInput aria-label="first" />
      <SequentialInput aria-label="next" />
    </SequentialInputGroup>);
    const first = screen.getByLabelText("first");
    const next = screen.getByLabelText("next");
    first.focus();
    fireEvent.change(first, { target: { value: "A" } });
    fireEvent.keyDown(first, { key: "Tab" });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Enter" });
    expect(document.activeElement).toBe(next);
  });

  it("stops at the last field and supports disabling auto advance", () => {
    vi.useFakeTimers();
    render(<SequentialInputGroup>
      <SequentialInput aria-label="disabled-auto" autoAdvance={false} />
      <SequentialInput aria-label="last" />
    </SequentialInputGroup>);
    const disabledAuto = screen.getByLabelText("disabled-auto");
    const last = screen.getByLabelText("last");
    disabledAuto.focus();
    fireEvent.change(disabledAuto, { target: { value: "A" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(disabledAuto);
    last.focus();
    fireEvent.change(last, { target: { value: "B" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(last);
  });

  it("validates decimal input independently", () => {
    expect(isDecimalInputValue("12.50")).toBe(true);
    expect(isDecimalInputValue(".5")).toBe(true);
    expect(isDecimalInputValue("中文")).toBe(false);
  });

  it("includes a dropdown in left-to-right delayed navigation", () => {
    vi.useFakeTimers();
    render(<SequentialInputGroup>
      <SequentialInput aria-label="last number" />
      <SequentialSelect aria-label="ringing"><option value="">請選擇</option><option value="intermittent">間歇性</option></SequentialSelect>
      <SequentialInput aria-label="next row" defaultValue="12" />
    </SequentialInputGroup>);
    const number = screen.getByLabelText("last number");
    const ringing = screen.getByLabelText("ringing");
    const next = screen.getByLabelText("next row") as HTMLInputElement;
    number.focus();
    fireEvent.change(number, { target: { value: "5" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(ringing);
    fireEvent.change(ringing, { target: { value: "intermittent" } });
    vi.advanceTimersByTime(SEQUENTIAL_INPUT_DELAY_MS);
    expect(document.activeElement).toBe(next);
    expect(next.selectionStart).toBe(0);
    expect(next.selectionEnd).toBe(2);
  });
});
