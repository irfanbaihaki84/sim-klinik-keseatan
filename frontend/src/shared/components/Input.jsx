export default function Input({
  label,
  error,
  hint,
  id,
  className = '',
  as = 'input',
  children,
  ...props
}) {
  const inputId = id || props.name;
  const fieldClass = `w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-clinic-600/20 ${
    error ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-clinic-700'
  } ${className}`;

  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-slate-700">
          {label}
        </label>
      )}
      {as === 'textarea' ? (
        <textarea id={inputId} className={fieldClass} {...props} />
      ) : as === 'select' ? (
        <select id={inputId} className={fieldClass} {...props}>
          {children}
        </select>
      ) : (
        <input id={inputId} className={fieldClass} {...props} />
      )}
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
      {!error && hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
