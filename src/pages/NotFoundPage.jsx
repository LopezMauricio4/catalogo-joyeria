import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { notFoundCopy } from '../data/notFound';
import useDocumentMeta from '../hooks/useDocumentMeta';
import { lastCatalog } from '../utils/lastCatalog';

export default function NotFoundPage() {
  const heading = useRef(null);
  useDocumentMeta(notFoundCopy);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  return <section className="shop-shell catalog-empty">
    <h1 ref={heading} tabIndex={-1}>{notFoundCopy.title}</h1>
    <p>{notFoundCopy.description}</p>
    <Link to={lastCatalog()} className="shop-button">{notFoundCopy.action}</Link>
  </section>;
}
