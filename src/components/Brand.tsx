import { ScanText } from "lucide-react";
import { cn } from "@/lib/utils";

export function Brand({ sidebar = false, compact = false }: { sidebar?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          sidebar ? "bg-sidebar-primary text-sidebar-primary-foreground" : "bg-primary text-primary-foreground",
        )}
      >
        <ScanText className="h-5 w-5" strokeWidth={1.8} />
      </div>
      <div>
        <p className={cn("text-xl font-semibold tracking-[-0.035em]", sidebar && "text-sidebar-foreground")}>
          Doc<span className={sidebar ? "text-sidebar-primary" : "text-primary"}>Query</span>
        </p>
        {!compact && (
          <p className={cn("mt-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground", sidebar && "text-sidebar-muted")}>
            Document intelligence
          </p>
        )}
      </div>
    </div>
  );
}
