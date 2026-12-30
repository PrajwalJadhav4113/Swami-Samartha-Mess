import { useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";

export function PasswordField({ value, onChange, create = false }: {
  value: string;
  onChange: (value: string) => void;
  create?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label className="form-label" htmlFor="password">Password{create && " *"}</label>
      <div className="relative">
        <LockKeyhole size={18} className="field-icon" />
        <input id="password" name={create ? "reg_password" : "login_password"} type={visible ? "text" : "password"}
          autoComplete={create ? "new-password" : "current-password"} required={create} value={value}
          onChange={e => onChange(e.target.value)} placeholder={create ? "Create a password" : "Enter password"} className="form-input pr-12" />
        <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground hover:text-leaf">
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </div>
  );
}
