import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, QrCode, X } from 'lucide-react';
import type { Plant, Zone } from '../types';

interface QrPrintModalProps {
  zone: Zone;
  plants: Plant[];
  onClose: () => void;
}

export function QrPrintModal({ zone, plants, onClose }: QrPrintModalProps) {
  const [qrMap, setQrMap] = useState<Record<number, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: Record<number, string> = {};
      for (const p of plants) {
        const url = `${window.location.origin}/?plant=${p.id}`;
        try {
          next[p.id] = await QRCode.toDataURL(url, { width: 140, margin: 1 });
        } catch {
          // ignore
        }
      }
      if (!cancelled) setQrMap(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [plants]);

  return (
    <div className="modal-backdrop qr-print-backdrop" onClick={onClose}>
      <div className="modal qr-print-modal" style={{ width: 'min(680px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header no-print">
          <h3><QrCode size={17} /> Etiquetas QR para macetas — {zone.name}</h3>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => window.print()}>
              <Printer size={15} /> Imprimir / Guardar PDF
            </button>
            <button type="button" className="btn-icon" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <p className="muted small no-print" style={{ marginBottom: 12 }}>
          Al escanear cada código desde la cámara del celular se abre directo la ficha de esa planta en Plantafari.
        </p>

        {plants.length === 0 ? (
          <p className="muted">No hay plantas en esta zona todavía.</p>
        ) : (
          <div className="qr-grid">
            {plants.map((p) => (
              <div key={p.id} className="qr-card">
                {qrMap[p.id] && <img src={qrMap[p.id]} alt={`QR ${p.name}`} />}
                <div className="qr-title">{p.name}</div>
                <div className="qr-sub">{p.strain || p.plant_type}</div>
                <div className="qr-meta">
                  {zone.name} · {p.pot_liters}L · #{p.id}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
