import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BriefcaseBusiness, Camera, LoaderCircle, Mail, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { removeAvatar, updateProfile, uploadAvatar } from "@/lib/profiles.functions";
import { PROFILE_LIMITS } from "@/lib/profile-utils";
import { AVATAR_ACCEPT, validateAvatarFile } from "@/lib/avatar-utils";
import type { UserProfile } from "@/lib/profile-types";
import { ProfileAvatar } from "./ProfileAvatar";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

interface ProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: UserProfile;
  email: string;
}

export function ProfileDialog({ open, onOpenChange, profile, email }: ProfileDialogProps) {
  const queryClient = useQueryClient();
  const updateProfileFn = useServerFn(updateProfile);
  const uploadAvatarFn = useServerFn(uploadAvatar);
  const removeAvatarFn = useServerFn(removeAvatar);
  const photoInput = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.display_name ?? "");
    setJobTitle(profile.job_title ?? "");
    setBio(profile.bio ?? "");
    setError("");
  }, [open, profile.id, profile.display_name, profile.job_title, profile.bio]);

  useEffect(() => {
    if (open) setAvatarUrl(profile.avatar_url);
  }, [open, profile.avatar_url]);

  async function refreshProfile() {
    await queryClient.invalidateQueries({ queryKey: ["profile"] });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await updateProfileFn({ data: { displayName, jobTitle, bio } });
      await refreshProfile();
      toast.success("Profile updated");
      onOpenChange(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update your profile. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(selected: File) {
    setPhotoBusy(true);
    setError("");
    try {
      validateAvatarFile(selected);
      const body = new FormData();
      body.append("file", selected);
      const updated = await uploadAvatarFn({ data: body });
      setAvatarUrl(updated.avatar_url);
      await refreshProfile();
      toast.success("Profile photo updated");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload your photo. Please try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    setError("");
    try {
      await removeAvatarFn();
      setAvatarUrl(null);
      await refreshProfile();
      toast.success("Profile photo removed");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove your photo. Please try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl p-6 sm:p-7">
        <DialogHeader>
          <DialogTitle className="text-2xl tracking-[-0.03em]">Your profile</DialogTitle>
          <DialogDescription className="flex items-center gap-2 pt-1">
            <Mail className="h-3.5 w-3.5" /> {email}
          </DialogDescription>
        </DialogHeader>
        <div className="my-2 flex items-center gap-4 rounded-2xl bg-secondary p-4">
          <ProfileAvatar name={displayName || email} avatarUrl={avatarUrl} className="h-16 w-16 text-xl" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Profile photo</p>
            <p className="mt-0.5 text-xs text-muted-foreground">JPEG, PNG or WebP, up to 2 MB.</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                ref={photoInput}
                type="file"
                hidden
                accept={AVATAR_ACCEPT}
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  if (selected) void uploadPhoto(selected);
                  event.target.value = "";
                }}
              />
              <Button type="button" variant="outline" size="sm" disabled={busy || photoBusy} onClick={() => photoInput.current?.click()}>
                {photoBusy ? <LoaderCircle className="animate-spin" /> : <Camera />} {avatarUrl ? "Replace" : "Upload"}
              </Button>
              {avatarUrl && (
                <Button type="button" variant="ghost" size="sm" disabled={busy || photoBusy} onClick={() => void removePhoto()} aria-label="Remove profile photo">
                  <Trash2 /> Remove
                </Button>
              )}
            </div>
          </div>
        </div>
        <form onSubmit={submit} className="mt-2 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="profile-display-name">Display name</Label>
            <Input
              id="profile-display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={PROFILE_LIMITS.displayName}
              autoComplete="name"
              required
              className="h-11 rounded-xl"
              placeholder="Your name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-job-title">Job title <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <div className="relative">
              <BriefcaseBusiness className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="profile-job-title"
                value={jobTitle}
                onChange={(event) => setJobTitle(event.target.value)}
                maxLength={PROFILE_LIMITS.jobTitle}
                autoComplete="organization-title"
                className="h-11 rounded-xl pl-10"
                placeholder="e.g. Operations manager"
              />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="profile-bio">Short bio <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <span className="text-[11px] text-muted-foreground">{bio.length}/{PROFILE_LIMITS.bio}</span>
            </div>
            <Textarea
              id="profile-bio"
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={PROFILE_LIMITS.bio}
              rows={4}
              className="resize-none rounded-xl"
              placeholder="A little about yourself"
            />
          </div>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy || photoBusy}>Cancel</Button>
            <Button type="submit" disabled={busy || photoBusy || !displayName.trim()}>
              {busy && <LoaderCircle className="animate-spin" />}
              {busy ? "Saving…" : "Save profile"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
