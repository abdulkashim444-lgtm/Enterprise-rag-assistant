import { cn } from "@/lib/utils";

interface ProfileAvatarProps {
  name: string;
  avatarUrl: string | null;
  className?: string;
}

export function ProfileAvatar({ name, avatarUrl, className }: ProfileAvatarProps) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary text-sm font-semibold text-primary", className)}>
      {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
