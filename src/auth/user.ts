import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(320).email(),
  password: z.string().min(12).max(128),
}).strict();

export const createUserSchema = loginSchema;

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = LoginInput;

export type AuthUser = {
  id: string;
  email: string;
  active: boolean;
};

export type AuthenticatedUser = Pick<AuthUser, "id" | "email">;
