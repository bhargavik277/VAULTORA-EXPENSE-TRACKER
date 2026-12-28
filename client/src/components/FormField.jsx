import { Eye, EyeOff } from 'lucide-react'

export default function FormField({
  id,
  label,
  icon: Icon,
  error,
  type = 'text',
  value,
  onChange,
  placeholder,
  autoComplete,
  autoFocus = false,
  showToggle = false,
  revealed = false,
  onToggleReveal,
}) {
  const errorId = `${id}-error`
  const inputType = showToggle && revealed ? 'text' : type

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-text mb-1.5">
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        )}
        <input
          id={id}
          name={id}
          type={inputType}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          data-dialog-autofocus={autoFocus ? '' : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`w-full bg-surface-2 border rounded-md py-2.5 text-sm text-text placeholder:text-text-muted/60 transition focus:outline-none focus:ring-2 ${
            error
              ? 'border-danger focus:border-danger focus:ring-danger/20'
              : 'border-border focus:border-primary focus:ring-primary/25'
          } ${Icon ? 'pl-10' : 'pl-3.5'} ${showToggle ? 'pr-10' : 'pr-3.5'}`}
        />
        {showToggle && (
          <button
            type="button"
            onClick={onToggleReveal}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text p-1 rounded-sm transition cursor-pointer"
            aria-label={revealed ? 'Hide password' : 'Show password'}
          >
            {revealed ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} className="text-xs text-danger mt-1.5" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
