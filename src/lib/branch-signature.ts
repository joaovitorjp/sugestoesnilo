import { z } from "zod";

const pointSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

export const branchSignatureSchema = z.object({
  aspectRatio: z.number().min(0.25).max(5).optional(),
  strokes: z.array(z.array(pointSchema).min(2).max(2000)).min(1).max(100),
}).refine((signature) => {
  const count = signature.strokes.reduce((sum, stroke) => sum + stroke.length, 0);
  return count <= 10000 && signature.strokes.some((stroke) => {
    const first = stroke[0];
    return first && stroke.some((point) => Math.abs(point.x - first.x) > 0.005 || Math.abs(point.y - first.y) > 0.005);
  });
}, "Assinatura obrigatória: assine antes de enviar.");

export type BranchSignature = z.infer<typeof branchSignatureSchema>;

export function parseBranchSignature(value: unknown): BranchSignature | null {
  const parsed = branchSignatureSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}