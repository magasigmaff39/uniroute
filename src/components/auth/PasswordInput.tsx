import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/** A password field with a show/hide button (sign-in, registration, password reset, settings). */
export const PasswordInput: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete: string;
  name?: string;
  showLabel: string;
  hideLabel: string;
  id?: string;
  invalid?: boolean;
  describedBy?: string;
}> = ({ value, onChange, placeholder, autoComplete, name, showLabel, hideLabel, id, invalid, describedBy }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        name={name}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? describedBy : undefined}
        className="ar-input pr-11"
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
        aria-label={show ? hideLabel : showLabel}
        title={show ? hideLabel : showLabel}
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
};
