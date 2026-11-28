import { useEffect, useRef, useState } from "react";
import SignaturePad from "signature_pad";
import { Eraser, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { parseBranchSignature, type BranchSignature } from "@/lib/branch-signature";

export function SignaturePreview({ signature }: { signature: BranchSignature }) {
  return (
    <svg viewBox={`0 0 1000 ${1000 / (signature.aspectRatio ?? 2.5)}`} role="img" aria-label="Assinatura registrada" className="max-h-48 w-full rounded-md bg-signature-paper text-signature-ink">
      {signature.strokes.map((stroke, index) => (
        <polyline key={index} points={stroke.map((point) => `${point.x * 1000},${point.y * 1000 / (signature.aspectRatio ?? 2.5)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export function BranchSignatureDialog({ open, onOpenChange, saving, branchName, onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saving: boolean;
  branchName: string;
  onConfirm: (signature: BranchSignature) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent className="max-h-[95dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg p-4 sm:p-6" onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }} onPointerDownOutside={(event) => { if (saving) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle>Assinatura do responsável</DialogTitle>
          <DialogDescription>{branchName} · Assinatura obrigatória para confirmar o envio.</DialogDescription>
        </DialogHeader>
        <SignatureField saving={saving} onConfirm={onConfirm} onCancel={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SignatureField({ saving, onConfirm, onCancel }: {
  saving: boolean;
  onConfirm: (signature: BranchSignature) => Promise<void>;
  onCancel: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pad = new SignaturePad(canvas, { penColor: getComputedStyle(canvas).color, minWidth: 1.2, maxWidth: 2.5 });
    padRef.current = pad;
    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height || (width === rect.width && height === rect.height)) return;
      const data = pad.toData();
      const previousWidth = width;
      const previousHeight = height;
      width = rect.width;
      height = rect.height;
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad.clear();
      if (previousWidth && previousHeight) {
        const scale = Math.min(width / previousWidth, height / previousHeight);
        pad.fromData(data.map((group) => ({ ...group, points: group.points.map((point) => ({ ...point, x: point.x * scale, y: point.y * scale })) })));
      }
    };
    const endStroke = () => { setHasInk(!pad.isEmpty()); setError(""); };
    pad.addEventListener("endStroke", endStroke);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    return () => { observer.disconnect(); pad.removeEventListener("endStroke", endStroke); pad.off(); padRef.current = null; };
  }, []);

  useEffect(() => {
    if (saving) padRef.current?.off();
    else padRef.current?.on();
  }, [saving]);

  function confirm() {
    const pad = padRef.current;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!pad || !rect?.width || !rect.height) return;
    const signature = parseBranchSignature({ aspectRatio: rect.width / rect.height, strokes: pad.toData().map((group) => group.points.map((point) => ({ x: Math.max(0, Math.min(1, point.x / rect.width)), y: Math.max(0, Math.min(1, point.y / rect.height)) }))).filter((stroke) => stroke.length >= 2) });
    if (!signature) { setError("Assine no campo antes de enviar."); return; }
    void onConfirm(signature);
  }

  return (
    <>
      <canvas ref={canvasRef} aria-label="Campo para desenhar assinatura" className="h-[min(42dvh,320px)] min-h-40 w-full touch-none rounded-md border border-input bg-signature-paper text-signature-ink" />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <DialogFooter className="gap-2 sm:justify-between sm:space-x-0">
        <Button type="button" variant="outline" disabled={saving || !hasInk} onClick={() => { padRef.current?.clear(); setHasInk(false); setError(""); }}><Eraser className="mr-2 h-4 w-4" />Limpar assinatura</Button>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>Cancelar</Button>
          <Button type="button" disabled={saving} onClick={confirm}><Send className="mr-2 h-4 w-4" />{saving ? "Enviando..." : "Assinar e enviar"}</Button>
        </div>
      </DialogFooter>
    </>
  );
}