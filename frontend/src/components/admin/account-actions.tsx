"use client";
// Row actions on /admin/accounts: suspend/reactivate (ACC-15, ACC-16) and
// reset password (ACC-07a). Admin rows have no actions; deactivated accounts
// can't be changed (the backend answers 409). After a change the list refreshes.
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckIcon, CopyIcon, MoreHorizontalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormAlert } from "@/components/common/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch, applyApiErrors, type Role } from "@/lib/api";

// One row of GET /admin/accounts
export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "active" | "suspended" | "deactivated";
  providerType?: "airline" | "hotel";
  providerId?: string;
  createdAt?: string;
}

type Open = "suspend" | "reactivate" | "reset" | null;

export function AccountActions({ account }: { account: AdminAccount }) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);

  if (account.role === "admin" || account.status === "deactivated") return null;

  const changeStatus = async (action: "suspend" | "reactivate") => {
    await apiFetch(`/admin/accounts/${account.id}/${action}`, { method: "PATCH" });
    toast.success(action === "suspend" ? `${account.name} was suspended.` : `${account.name} was reactivated.`);
    router.refresh();
  };

  return (
    <>
      {/* modal={false}: lets the dialogs below open cleanly from a menu item */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${account.name}`}>
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {account.status === "active" ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setOpen("suspend")}>
              Suspend
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setOpen("reactivate")}>Reactivate</DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setOpen("reset")}>Reset password</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={open === "suspend"}
        onOpenChange={(v) => !v && setOpen(null)}
        title={`Suspend ${account.name}?`}
        description="They will be logged out everywhere and can't log in until an admin reactivates the account. They get a notification."
        confirmLabel="Suspend"
        destructive
        onConfirm={() => changeStatus("suspend")}
      />
      <ConfirmDialog
        open={open === "reactivate"}
        onOpenChange={(v) => !v && setOpen(null)}
        title={`Reactivate ${account.name}?`}
        description="They will be able to log in again."
        confirmLabel="Reactivate"
        onConfirm={() => changeStatus("reactivate")}
      />
      <ResetPasswordDialog
        account={account}
        open={open === "reset"}
        onOpenChange={(v) => !v && setOpen(null)}
      />
    </>
  );
}

// Same rules as the backend's PASSWORD_REGEX; empty means "generate one"
const resetSchema = z.object({
  temporaryPassword: z
    .string()
    .max(72, "Use at most 72 characters.")
    .refine(
      (v) => v === "" || /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(v),
      "Password must be at least 8 characters and contain a letter and a digit",
    ),
});
type ResetValues = z.infer<typeof resetSchema>;

function ResetPasswordDialog({
  account,
  open,
  onOpenChange,
}: {
  account: AdminAccount;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { temporaryPassword: "" } });

  function close(value: boolean) {
    if (isSubmitting) return;
    onOpenChange(value);
    if (!value) {
      reset();
      setFormError(null);
      setGenerated(null);
      setCopied(false);
    }
  }

  const onSubmit = handleSubmit(async ({ temporaryPassword }) => {
    setFormError(null);
    try {
      const res = await apiFetch<{ id: string; mustChangePassword: boolean; temporaryPassword?: string }>(
        `/admin/users/${account.id}/reset-password`,
        { method: "POST", body: temporaryPassword ? { temporaryPassword } : {} },
      );
      if (res.temporaryPassword) {
        setGenerated(res.temporaryPassword);
      } else {
        toast.success(`Password reset. ${account.name} must change it at the next login.`);
        close(false);
      }
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  async function copy() {
    if (!generated) return;
    try {
      await navigator.clipboard.writeText(generated);
      setCopied(true);
    } catch {
      toast.error("Could not copy. Select the password and copy it manually.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md" showCloseButton={!isSubmitting}>
        {generated ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Temporary password</DialogTitle>
              <DialogDescription>
                Give this password to {account.name}. They must set a new one when they log in.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2 rounded-lg border bg-muted/50 p-3">
              <code className="flex-1 font-mono text-base break-all select-all">{generated}</code>
              <Button type="button" variant="outline" size="sm" onClick={copy}>
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <Alert>
              <AlertDescription>This password is shown only once. It can&apos;t be viewed again later.</AlertDescription>
            </Alert>
            <DialogFooter>
              <Button type="button" onClick={() => close(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Reset password for {account.name}?</DialogTitle>
              <DialogDescription>
                Their current password stops working and they are logged out everywhere. They must choose a new
                password at the next login.
              </DialogDescription>
            </DialogHeader>
            <FormAlert message={formError} />
            <Field data-invalid={!!errors.temporaryPassword}>
              <FieldLabel htmlFor={`temp-${account.id}`}>Temporary password (optional)</FieldLabel>
              <Input
                id={`temp-${account.id}`}
                type="text"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!errors.temporaryPassword}
                {...register("temporaryPassword")}
              />
              {errors.temporaryPassword ? (
                <FieldError errors={[errors.temporaryPassword]} />
              ) : (
                <FieldDescription>Leave empty to generate one. A generated password is shown once.</FieldDescription>
              )}
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => close(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Spinner />}
                Reset password
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
