"use client";
import { useState, type ReactNode } from "react";

export function ModalTrigger({
  buttonLabel,
  buttonClassName = "btn-primary",
  title,
  children,
}: {
  buttonLabel: string;
  buttonClassName?: string;
  title: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={buttonClassName} onClick={() => setOpen(true)}>
        {buttonLabel}
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{title}</h2>
              <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600">
                ✕ Close
              </button>
            </div>
            {children}
          </div>
        </div>
      ) : null}
    </>
  );
}
