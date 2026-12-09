import { z } from "zod";

/** Spec 026: «Pegar enlace» reads a pin from pasted text (research R9). */
export const mapLinkRequestSchema = z.object({ text: z.string().trim().min(1).max(2000) }).strict();
export type MapLinkRequestBody = z.infer<typeof mapLinkRequestSchema>;

export interface MapLinkResult {
  latitude: number;
  longitude: number;
  source: "coordinates" | "google" | "waze";
}
