import { z } from 'zod';
import { parseExpectedStatusCodes } from './stats.js';

export const ALLOWED_INTERVALS = [5, 10, 30, 60, 360, 1440] as const;

export const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
  name: z.string().trim().max(80).optional(),
});

export const signInSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.'),
});

export const monitorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Monitor name is required.')
    .max(80, 'Monitor name must be 80 characters or fewer.'),
  url: z.string().trim().min(1, 'URL is required.').max(2048, 'URL is too long.'),
  intervalMinutes: z.coerce
    .number()
    .int()
    .refine(
      (v): v is (typeof ALLOWED_INTERVALS)[number] =>
        (ALLOWED_INTERVALS as readonly number[]).includes(v),
      'Choose a valid check interval (5 min, 10 min, 30 min, 1 hour, 6 hours, or 24 hours).'
    ),
  method: z.enum(['GET', 'HEAD']).default('GET'),
  timeoutSeconds: z.coerce
    .number()
    .int()
    .min(1, 'Timeout must be between 1 and 30 seconds.')
    .max(30, 'Timeout must be between 1 and 30 seconds.')
    .default(10),
  expectedStatusCodes: z
    .string()
    .trim()
    .default('200-299')
    .refine(
      (spec) => parseExpectedStatusCodes(spec) !== null,
      'Enter valid HTTP status codes or ranges like "200-299" or "200,204".'
    ),
  failureThreshold: z.coerce
    .number()
    .int()
    .min(1, 'Failures before incident must be between 1 and 10.')
    .max(10, 'Failures before incident must be between 1 and 10.')
    .default(3),
  retries: z.coerce
    .number()
    .int()
    .min(0, 'Retries must be between 0 and 2.')
    .max(2, 'Retries must be between 0 and 2.')
    .default(1),
  followRedirects: z.boolean().default(false),
  alertEnabled: z.boolean().default(true),
});

export const statusPageSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Status page title is required.')
    .max(80, 'Title must be 80 characters or fewer.'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, 'Slug must be at least 2 characters.')
    .max(60, 'Slug must be 60 characters or fewer.')
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug can only contain lowercase letters, numbers, and single hyphens.'
    ),
  monitorIds: z.array(z.string().min(1)).max(20),
});
