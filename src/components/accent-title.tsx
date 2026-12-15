import type { ReactNode } from "react";

/**
 * Renders a heading where one word/phrase is set in the editorial serif in
 * blood red. Keeps the accent editable via the content admin without brittle
 * HTML in the database.
 */
export function AccentTitle({
  title,
  accent,
  className = "",
  accentClassName = "",
  as: Tag = "span",
}: {
  title: string;
  accent: string;
  className?: string;
  accentClassName?: string;
  as?: "span" | "h1" | "h2" | "h3";
}) {
  const lines = title.split("\n");
  const accentTrimmed = accent.trim();

  const content: ReactNode = lines.map((line, lineIndex) => {
    const index = accentTrimmed ? line.indexOf(accentTrimmed) : -1;
    return (
      <span key={`${line}-${lineIndex}`} className="block">
        {index === -1 ? (
          line
        ) : (
          <>
            {line.slice(0, index)}
            <em
              className={`font-serif font-normal italic tracking-[-0.01em] text-blood ${accentClassName}`}
            >
              {line.slice(index, index + accentTrimmed.length)}
            </em>
            {line.slice(index + accentTrimmed.length)}
          </>
        )}
      </span>
    );
  });

  return <Tag className={className}>{content}</Tag>;
}
