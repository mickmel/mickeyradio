import { z } from "zod";
export const clipInput = z.object({ id: z.string().uuid(), episodeId: z.string().uuid(), position: z.number().finite().min(0).max(172800) });
export const clipEditInput = z.object({ id: z.string().uuid(), note: z.string().max(4000) });
export const clipIdInput = z.object({ id: z.string().uuid() });
export const clipListInput = z.object({ page: z.number().int().min(0).max(10000).default(0), archived: z.boolean().default(false) });
export const clipArchiveInput = z.object({ id: z.string().uuid(), archived: z.boolean() });
export function clipWindow(position: number, duration = 0) {
  const at = Math.max(0, position);
  const start = Math.round(Math.max(0, at - 15) * 1000) / 1000;
  const end = Math.round((duration > at ? Math.min(duration, at + 30) : at + 30) * 1000) / 1000;
  return { start, end };
}