import { z } from 'zod';

import { emailSchema } from './common.schema';

const MIN_PASSWORD_LENGTH = 8;

export const createUserSchema = z.object({
  email: emailSchema,
  password: z.string().min(MIN_PASSWORD_LENGTH).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const createAdminSchema = z.object({
  email: emailSchema,
  password: z.string().min(MIN_PASSWORD_LENGTH, 'Wachtwoord moet minimaal 8 tekens zijn'),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
});

export type CreateAdminInput = z.infer<typeof createAdminSchema>;

export const deleteUserByEmailSchema = z.object({
  email: emailSchema,
});

export type DeleteUserByEmailInput = z.infer<typeof deleteUserByEmailSchema>;

export const deleteUserByIdOrEmailSchema = z
  .object({
    userId: z.string().optional(),
    email: z.string().email().optional(),
  })
  .refine((data) => data.userId || data.email, {
    message: 'Either userId or email is required',
  });

export type DeleteUserByIdOrEmailInput = z.infer<typeof deleteUserByIdOrEmailSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
