// Hovering the title of a record (a communication, task, etc.) shows its
// long free-text field in a banner — otherwise that content is never shown
// anywhere in the list views, only inside the edit form.
export function RecordTitleWithTooltip({
  title,
  content,
  className = "font-medium",
}: {
  title: string;
  content?: unknown;
  className?: string;
}) {
  const text = typeof content === "string" ? content.trim() : "";
  if (!text) {
    return <div className={className}>{title}</div>;
  }
  return (
    <div className="group relative inline-block">
      <div className={`${className} cursor-help underline decoration-dotted decoration-gray-400 underline-offset-2`}>
        {title}
      </div>
      <div
        role="tooltip"
        className="invisible absolute left-0 top-full z-20 mt-1 w-72 max-w-[85vw] whitespace-pre-wrap rounded-lg bg-navy-950 p-3 text-xs font-normal text-white opacity-0 shadow-lg transition-opacity delay-150 group-hover:visible group-hover:opacity-100"
      >
        {text}
      </div>
    </div>
  );
}
