interface SettingRowProps {
  label: string;
  hint?: string;
  /** The id of the row's control, so that the label names it. */
  htmlFor?: string;
  children: React.ReactNode;
}

export default function SettingRow({ label, hint, htmlFor, children }: SettingRowProps) {
  const Label = htmlFor ? 'label' : 'p';
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-gray-200 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <Label htmlFor={htmlFor} className="text-base text-gray-900">
          {label}
        </Label>
        {hint && <p className="text-sm text-gray-500">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
