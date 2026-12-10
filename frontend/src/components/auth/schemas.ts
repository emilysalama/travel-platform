// Client-side rules mirroring the backend DTOs (ACC-01, ACC-04). The backend still validates everything.
import { z } from "zod";

export const PASSWORD_MESSAGE = "Use at least 8 characters, with at least one letter and one digit.";

const email = z.string().trim().min(1, "Enter your email.").email("Email is invalid");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});
export type LoginValues = z.infer<typeof loginSchema>;

const newPassword = z
  .string()
  .min(8, PASSWORD_MESSAGE)
  .max(72, "Use at most 72 characters.")
  .regex(/[A-Za-z]/, PASSWORD_MESSAGE)
  .regex(/\d/, PASSWORD_MESSAGE);

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Use at most 100 characters."),
  email: email.max(254),
  password: newPassword,
  consentAccepted: z.boolean().refine((v) => v, "You must accept the terms and privacy policy"),
});
export type RegisterValues = z.infer<typeof registerSchema>;

// ACC-08, ACC-07a, ACC-13. confirmPassword is client-only (not sent to the backend).
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").max(72, "Use at most 72 characters."),
    newPassword,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  })
  .refine((v) => !v.currentPassword || v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "New password must be different from the current password",
  });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

// ACC-07 (bonus): forgot password + reset with the emailed link
export const forgotPasswordSchema = z.object({ email: email.max(254) });
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    newPassword,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
