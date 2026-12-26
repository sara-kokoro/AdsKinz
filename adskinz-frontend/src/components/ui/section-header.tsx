import type { ReactNode } from "react";

interface SectionHeaderProps {
  title: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({ title, action, className = "" }: SectionHeaderProps) {
  return (
    <div className={`mb-3 flex items-center justify-between ${className}`}>
      <h2 className="text-[17px] font-bold tracking-tight text-foreground">{title}</h2>
      {action && <div className="text-[14px] font-medium text-primary">{action}</div>}
    </div>
  );
}
