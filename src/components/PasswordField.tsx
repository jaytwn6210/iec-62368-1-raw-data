import { useId, useState, type ChangeEventHandler, type KeyboardEventHandler } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordFieldProps {
  label: string;
  value: string;
  autoComplete: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
}

export function PasswordField({ label, value, autoComplete, onChange, onKeyDown }: PasswordFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return <div className="password-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-input-wrap">
      <input id={id} type={visible ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={onChange} onKeyDown={onKeyDown} />
      <button type="button" aria-label={`${visible ? "隱藏" : "顯示"}${label}`} aria-pressed={visible} onClick={() => setVisible((current) => !current)}>
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  </div>;
}
