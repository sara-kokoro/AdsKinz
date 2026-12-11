import type { ReactNode } from "react";

interface JCardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  onClick?: () => void;
}

export function JCard({ children, className = "", interactive, onClick }: JCardProps) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`block w-full rounded-2xl border border-border bg-surface p-4 text-left ${
        interactive ? "card-hover pressable" : ""
      } ${className}`}
    >
      {children}
    </Tag>
  );
}
