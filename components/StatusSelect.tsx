"use client";
import { useTransition } from "react";
import { updateRecordStatusAction } from "@/lib/actions";

export function StatusSelect({
  typeKey,
  recordId,
  projectId,
  statusField,
  options,
  value,
}: {
  typeKey: string;
  recordId: string;
  projectId: string;
  statusField: string;
  options: string[];
  value: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <select
      defaultValue={value}
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value;
        startTransition(() => {
          updateRecordStatusAction(typeKey, recordId, projectId, statusField, v);
        });
      }}
      className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs"
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}
