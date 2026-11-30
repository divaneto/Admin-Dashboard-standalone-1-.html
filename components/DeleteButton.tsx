"use client";

// A delete is unrecoverable, so every single one goes through this — a
// native confirm() dialog intercepting the form submit. No exceptions.
export function DeleteButton({
  action,
  confirmText,
  label = "✕ Delete",
  className = "btn-secondary text-red-600",
}: {
  action: (formData: FormData) => void | Promise<void>;
  confirmText: string;
  label?: string;
  className?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) {
          e.preventDefault();
        }
      }}
    >
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  );
}
