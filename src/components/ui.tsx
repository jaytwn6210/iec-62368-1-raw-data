import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type PropsWithChildren } from "react";
import { cn } from "../lib/utils";

export function Button({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cn("button", className)} {...props} />;
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  const empty = props.value === undefined || props.value === null ? undefined : String(props.value).trim() === "";
  return <input ref={ref} className={cn("input", className)} {...props} data-entry-empty={empty} />;
});

export function Badge({ children, tone = "default" }: PropsWithChildren<{ tone?: "default" | "warning" | "muted" }>) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function EmptyState({ title, children }: PropsWithChildren<{ title: string }>) {
  return <div className="empty-state"><div className="empty-icon">◇</div><h2>{title}</h2><p>{children}</p></div>;
}
