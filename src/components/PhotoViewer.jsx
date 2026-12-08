import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import ProductImage from './ProductImage';

/**
 * Full-screen photo: only the image on a dark ground. A tap closes it, a swipe changes photo,
 * Escape and the arrow keys do the same on a computer. The X stays as the visible way out.
 */
export default function PhotoViewer({ open, images, index, onMove, onClose, alt }) {
  const ref = useRef(null);
  const touch = useRef(null);
  const many = images.length > 1;

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => { dialog.close(); document.body.style.overflow = overflow; previous?.focus?.(); };
  }, [open]);

  const keyDown = event => {
    if (!many) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); onMove(1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); onMove(-1); }
  };
  const start = event => { const point = event.touches[0]; touch.current = { x: point.clientX, y: point.clientY, moved: false }; };
  const end = event => {
    const begin = touch.current;
    touch.current = null;
    if (!begin) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - begin.x, dy = point.clientY - begin.y;
    if (many && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { event.preventDefault(); onMove(dx < 0 ? 1 : -1); }
    else if (Math.abs(dy) > 80 && Math.abs(dy) > Math.abs(dx)) { event.preventDefault(); onClose(); }
  };
  // A tap on the photo or the dark ground closes; the buttons keep their own action.
  const click = event => { if (!event.target.closest('button')) onClose(); };

  return <dialog ref={ref} className="photo-viewer" aria-label={`${alt}, imagen ampliada`} onCancel={event => { event.preventDefault(); onClose(); }} onKeyDown={keyDown} onClick={click} onTouchStart={start} onTouchEnd={end}>
    {open && <>
      <ProductImage src={images[index]} alt={`${alt}, imagen ${index + 1} de ${images.length || 1}`} eager sizes="100vw" />
      <button type="button" className="photo-viewer-close" onClick={onClose} aria-label="Cerrar imagen"><X size={22} aria-hidden="true" /></button>
      {many && <>
        <button type="button" className="photo-viewer-arrow is-previous" onClick={() => onMove(-1)} aria-label="Imagen anterior"><ChevronLeft size={26} aria-hidden="true" /></button>
        <button type="button" className="photo-viewer-arrow is-next" onClick={() => onMove(1)} aria-label="Imagen siguiente"><ChevronRight size={26} aria-hidden="true" /></button>
      </>}
      <span className="sr-only" aria-live="polite">Imagen {index + 1} de {images.length || 1}</span>
    </>}
  </dialog>;
}
