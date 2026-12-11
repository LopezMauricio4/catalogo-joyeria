import { useState } from 'react';
import { Copy, Link2, Share2 } from 'lucide-react';
import Modal from './Modal';
import { useToast } from '../hooks/useToast';

const site = 'https://www.alpezjoyeria.com';
const links = [
  { label: 'Página principal', url: `${site}/` },
  { label: 'Catálogo general', url: `${site}/catalogo` },
  { label: 'Catálogo oro 18k', url: `${site}/oro-18k` },
  { label: 'Catálogo oro laminado 18k', url: `${site}/laminado` },
];

const copyText = async text => {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    // Older phones: copy through a hidden field.
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', ''); field.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(field); field.select();
    const done = document.execCommand('copy'); field.remove(); return done;
  }
};

/** Link icon that opens a short list of store links to share (phone share sheet) or copy. */
export default function ShareLinks() {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const copy = async link => {
    const done = await copyText(link.url);
    showToast(done ? `Enlace copiado: ${link.label}` : 'No se pudo copiar el enlace', done ? 'success' : 'error');
  };
  const share = async link => {
    if (!canShare) { copy(link); return; }
    try { await navigator.share({ title: `${link.label} · Alpez Joyería`, url: link.url }); } catch (error) { if (error?.name !== 'AbortError') copy(link); }
  };
  return <>
    <button type="button" className="share-links-button" aria-haspopup="dialog" aria-label="Compartir enlace de la tienda" title="Compartir enlace" onClick={() => setOpen(true)}><Link2 size={20} aria-hidden="true" /></button>
    <Modal open={open} onClose={() => setOpen(false)} title="Compartir enlace" className="share-links-dialog">
      <ul className="share-links-list">
        {links.map(link => <li key={link.url}>
          <button type="button" className="share-links-main" onClick={() => share(link)}>
            <span><strong>{link.label}</strong><small>{link.url.replace('https://www.', '')}</small></span>
            {canShare ? <Share2 size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          </button>
          {canShare && <button type="button" className="share-links-copy" aria-label={`Copiar enlace: ${link.label}`} onClick={() => copy(link)}><Copy size={18} aria-hidden="true" /></button>}
        </li>)}
      </ul>
    </Modal>
  </>;
}
