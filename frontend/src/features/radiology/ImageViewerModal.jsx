import { useState, useRef } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, X, Move } from 'lucide-react';

export default function ImageViewerModal({ isOpen, imageUrl, title, subtitle, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0 });

  if (!isOpen || !imageUrl) return null;

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleMouseDown = (e) => {
    draggingRef.current = true;
    startRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
  };

  const handleMouseMove = (e) => {
    if (!draggingRef.current) return;
    setOffset({
      x: e.clientX - startRef.current.x,
      y: e.clientY - startRef.current.y,
    });
  };

  const handleMouseUp = () => {
    draggingRef.current = false;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white"
      role="dialog"
      aria-modal="true"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-5 py-3">
        <div>
          <h3 className="text-sm font-bold text-white">{title || 'Radiology Image Viewer'}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1 text-xs text-slate-400 sm:inline-flex">
            <Move className="h-3.5 w-3.5" />
            Seret untuk pan
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 hover:bg-slate-700"
            title="Zoom Out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[54px] text-center font-mono text-xs font-bold">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, +(z + 0.25).toFixed(2)))}
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 hover:bg-slate-700"
            title="Zoom In"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-semibold hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              handleReset();
              onClose();
            }}
            className="rounded-lg bg-red-600 p-2 hover:bg-red-700"
            aria-label="Tutup viewer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive Pan/Zoom Stage */}
      <div
        className="relative flex flex-1 cursor-grab items-center justify-center overflow-hidden active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <img
          src={imageUrl}
          alt={title || 'Citra Radiologi'}
          draggable={false}
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
          }}
          className="max-h-[82vh] max-w-[90vw] select-none transition-transform duration-75"
        />
      </div>
    </div>
  );
}
