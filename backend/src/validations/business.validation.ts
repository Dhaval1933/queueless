import { z } from 'zod';
import { emailSchema, objectIdSchema, operatingHourSchema } from './common.validation';

const validateOperatingHoursArray = (
  hours: Array<z.infer<typeof operatingHourSchema>>,
  ctx: z.RefinementCtx
) => {
  const seenDays = new Set<number>();
  hours.forEach((entry, index) => {
    if (seenDays.has(entry.dayOfWeek)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [index, 'dayOfWeek'],
        message: `Duplicate operating hours entry for dayOfWeek ${entry.dayOfWeek}`,
      });
    }
    seenDays.add(entry.dayOfWeek);

    if (!entry.isClosed && entry.openTime >= entry.closeTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [index, 'closeTime'],
        message: 'closeTime must be later than openTime when open',
      });
    }
  });
};

const operatingHoursField = z
  .array(operatingHourSchema)
  .max(7, 'Cannot specify more than 7 operating days')
  .superRefine(validateOperatingHoursArray);

export const businessIdParamSchema = z.object({
  businessId: objectIdSchema,
});

export const businessStaffParamSchema = z.object({
  businessId: objectIdSchema,
  staffId: objectIdSchema,
});

export const createBusinessSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(120, 'Business name cannot exceed 120 characters'),
  description: z
    .string()
    .trim()
    .max(1000, 'Description cannot exceed 1000 characters')
    .default(''),
  address: z
    .string()
    .trim()
    .min(4, 'Address must be at least 4 characters')
    .max(300, 'Address cannot exceed 300 characters'),
  operatingHours: operatingHoursField.optional().default([]),
});

export const updateBusinessSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Business name must be at least 2 characters')
      .max(120, 'Business name cannot exceed 120 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000, 'Description cannot exceed 1000 characters')
      .optional(),
    address: z
      .string()
      .trim()
      .min(4, 'Address must be at least 4 characters')
      .max(300, 'Address cannot exceed 300 characters')
      .optional(),
    operatingHours: operatingHoursField.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateOperatingHoursSchema = z.object({
  operatingHours: operatingHoursField,
});

export const addStaffSchema = z.object({
  email: emailSchema,
  assignedQueues: z.array(objectIdSchema).default([]),
});

export const assignStaffQueuesSchema = z.object({
  assignedQueues: z.array(objectIdSchema),
});

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
export type UpdateBusinessInput = z.infer<typeof updateBusinessSchema>;
export type UpdateOperatingHoursInput = z.infer<typeof updateOperatingHoursSchema>;
export type AddStaffInput = z.infer<typeof addStaffSchema>;
export type AssignStaffQueuesInput = z.infer<typeof assignStaffQueuesSchema>;
