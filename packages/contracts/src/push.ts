import { z } from "zod";

/** Web push subscriptions for the host's alerts (feature 006, kept by spec 025). */
export const pushSubscriptionSchema = z
  .object({
    endpoint: z
      .string()
      .max(2048)
      .refine((value) => value.startsWith("https://"), "The endpoint must be https"),
    keys: z
      .object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) })
      .strict(),
    device: z.string().regex(/^[a-z0-9-]{1,40}$/),
  })
  .strict();
export type PushSubscriptionBody = z.infer<typeof pushSubscriptionSchema>;

export interface PushStatus {
  available: boolean;
  publicKey: string | null;
  devices: { id: string; device: string; createdAt: string }[];
}
