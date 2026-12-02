// Client-side rules mirroring the backend DTOs (ACC-01, ACC-04). The backend still validates everything.
import { z } from "zod";

export const PASSWORD_MESSAGE = "Use at least 8 characters, with at least one letter and one digit.";

const email = z.string().trim().min(1, "Enter your email.").email("Email is invalid");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Use at most 100 characters."),
  email: email.max(254),
  password: z
    .string()
    .min(8, PASSWORD_MESSAGE)
    .max(72, "Use at most 72 characters.")
    .regex(/[A-Za-z]/, PASSWORD_MESSAGE)
    .regex(/\d/, PASSWORD_MESSAGE),
  consentAccepted: z.boolean().refine((v) => v, "You must accept the terms and privacy policy"),
});
export type RegisterValues = z.infer<typeof registerSchema>;
