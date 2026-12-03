import { useLayoutEffect, useRef, useState } from 'react';
import { materialNames } from '../utils/catalog';

// Only one material at a time: oro 18k and oro laminado are never shown together.
const options = Object.entries(materialNames);

/** Material picker as a segmented control; a single indicator slides to the chosen option. */
export default function MaterialSegmented({ value, onChange }) {
  const group = useRef(null);
  const [indicator, setIndicator] = useState(null);

  useLayoutEffect(() => {
    const node = group.current;
    if (!node) return undefined;
    const measure = () => {
      const active = node.querySelector('[aria-pressed="true"]');
      setIndicator(active ? { x: active.offsetLeft, width: active.offsetWidth } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [value]);

  // The first placement must not animate from the left edge; later changes slide.
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    if (!indicator || ready) return undefined;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [indicator, ready]);

  return <fieldset className="catalog-material-filter">
    <legend className="sr-only">Filtrar por material</legend>
    <div ref={group} className={`catalog-materials material-segmented${indicator ? ' has-indicator' : ''}${ready ? ' is-ready' : ''}`}
      style={indicator ? { '--segment-x': `${indicator.x}px`, '--segment-w': `${indicator.width}px` } : undefined}>
      {indicator && <span className="material-segmented-indicator" aria-hidden="true" />}
      {options.map(([key, label]) => <button key={key} type="button" data-material={key} aria-pressed={value === key} onClick={() => onChange(key)}><span>{label}</span></button>)}
    </div>
  </fieldset>;
}
