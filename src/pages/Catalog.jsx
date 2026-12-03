import { WhatsAppIcon } from '../components/SocialIcon';
import { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import JewelryCard from '../components/JewelryCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import CatalogFilters from '../components/CatalogFilters';
import MaterialSegmented from '../components/MaterialSegmented';
import useDocumentMeta from '../hooks/useDocumentMeta';
import usePressFeedback from '../hooks/usePressFeedback';
import { categories } from '../data/mockProducts';
import { filterProducts, readCollectionFilters, resetCollectionFilters, validatePriceRange, formatPrice, categoriesWithProducts, pricePresets, sortOptions, materialNames } from '../utils/catalog';
import WhatsAppAdvisorButton from "../components/WhatsAppAdvisorButton";

// One real line per material under the title, so the difference is clear at a glance.
const materialNotes = {
  'oro-18k': 'Garantía de por vida en el material.',
  laminado: 'Garantía de 1 año por cambio de tonalidad.',
};

export default function Catalog({ products, isLoading = false, error = '', isSearching = false }) {
  const pressFeedback = usePressFeedback();
  useEffect(() => {
    if (isSearching) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [isSearching]);
  useDocumentMeta({ title: 'Catálogo', description: 'Descubre joyas en oro 18k y oro laminado. Elige tu pieza y recibe asesoría para comprar por WhatsApp.' });
  const [params, setParams] = useSearchParams();
  const filters = readCollectionFilters(params, products);
  const orderedCategories = categoriesWithProducts(categories, products, filters.material, filters.category);
  const categoryScroll = useRef(null);
  const chipScroll = useRef(null);
  // Keep the chosen chip visible in the horizontal row; only that row scrolls, never the page.
  useEffect(() => {
    const row = chipScroll.current;
    const chip = row?.querySelector('[aria-pressed="true"]');
    if (!row || !chip || !row.clientWidth) return;
    const chipBox = chip.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    const left = row.scrollLeft + chipBox.left - rowBox.left - (rowBox.width - chipBox.width) / 2;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollTo({ left: Math.max(0, left), behavior: smooth ? 'smooth' : 'instant' });
  }, [filters.category, isLoading]);
  const filtered = useMemo(() => filterProducts(products, readCollectionFilters(params, products)), [products, params]);
  // A search only looks in the chosen material; say so when the other one also has matches.
  const otherMaterial = Object.keys(materialNames).find(key => key !== filters.material);
  const otherMatches = filters.search ? filterProducts(products, { ...filters, material: otherMaterial }).length : 0;
  const advancedCount = Number(Boolean(filters.min || filters.max));
  const hasFilters = Boolean(filters.category || filters.search || advancedCount);
  const rangeError = validatePriceRange(filters.min, filters.max);
  const presets = useMemo(() => pricePresets(products), [products]);
  const categoryCount = key => filterProducts(products, { ...filters, category: key }).length;
  const pricePreset = presets.find(preset => preset.min === filters.min && preset.max === filters.max);
  const update = (changes, replace = false) => setParams(current => {
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key); });
    return next;
  }, { replace });
  const reset = () => setParams(resetCollectionFilters(params));
  // Quick category chips inside the sticky toolbar (mobile): one tap, no need to open Filtros.
  const categoryChips = <div ref={chipScroll} className="catalog-toolbar-categories" role="group" aria-label="Tipo de joya">
    {[{ key: '', label: 'Todas' }, ...orderedCategories].map(category => <button type="button" key={category.key} aria-pressed={filters.category === category.key} onClick={() => update({ categoria: category.key })}>{category.label}<span className="catalog-category-count">{categoryCount(category.key)}</span></button>)}
  </div>;
  // Changing material keeps the jewel type only if that material has pieces of it.
  const changeMaterial = material => update({ material, categoria: products.some(product => product.material === material && product.category === filters.category) ? filters.category : '' });
  const materialPicker = <MaterialSegmented value={filters.material} onChange={changeMaterial} />;
  return (
    <div className="catalog-page shop-shell" data-material={filters.material} {...pressFeedback}>
      {isSearching && <h1 className="sr-only">Buscar joyas</h1>}
      {!isSearching && <>
      <header className="catalog-intro catalog-material-intro">
        <div><h1>Catálogo de joyas</h1><p className="catalog-material-note">{materialNotes[filters.material]}</p></div>
        {materialPicker}
      </header>
      </>}

      {isSearching && <div className="catalog-search-row">{materialPicker}</div>}
      <nav className="catalog-category-navigation" aria-label="Filtrar prendas por categoría">
        <button type="button" className="catalog-category-scroll" aria-label="Desplazar categorías a la izquierda" onClick={() => categoryScroll.current?.scrollBy({ left: -220, behavior: 'smooth' })}><ChevronLeft size={16} /></button>
        <div ref={categoryScroll} className="catalog-categories" role="group" aria-label="Categoría" onKeyDown={event => {
          const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
          if (!direction) return;
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
          const target = buttons[buttons.indexOf(document.activeElement) + direction];
          if (target) { event.preventDefault(); target.focus(); target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
        }}>
          <button type="button" aria-pressed={!filters.category} onClick={() => update({ categoria: '' })}>Todas las piezas<span className="catalog-category-count">{categoryCount('')}</span></button>
          {orderedCategories.map(category => <button type="button" key={category.key} aria-pressed={filters.category === category.key} onClick={() => update({ categoria: category.key })}>{category.label}<span className="catalog-category-count">{categoryCount(category.key)}</span></button>)}
        </div>
        <button type="button" className="catalog-category-scroll" aria-label="Desplazar categorías a la derecha" onClick={() => categoryScroll.current?.scrollBy({ left: 220, behavior: 'smooth' })}><ChevronRight size={16} /></button>
      </nav>

      <section className="catalog-controls" aria-label="Buscar y filtrar joyas">
        <div className="catalog-toolbar"><div className="catalog-toolbar-actions"><CatalogFilters filters={filters} products={products} onApply={update} isLoading={isLoading} error={error} /><label className="catalog-sort"><span className="sr-only">Ordenar piezas</span><select value={filters.sort} onChange={event => update({ orden: event.target.value })}>{sortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label></div>{categoryChips}<p role="status" aria-live="polite">{isLoading ? 'Buscando tus próximas favoritas…' : error ? 'Catálogo no disponible' : `${filtered.length} ${filtered.length === 1 ? 'pieza' : 'piezas'}`}</p></div>
        {hasFilters && <div className="catalog-active-filters" aria-label="Filtros aplicados" data-only-category={!filters.search && !advancedCount}>
          {filters.search && <button onClick={() => update({ q: '' })}>“{filters.search}” <X size={13} /><span className="sr-only">Quitar búsqueda</span></button>}
          {filters.category && <button className="catalog-active-category" onClick={() => update({ categoria: '' })}>{categories.find(item => item.key === filters.category)?.label || filters.category}<X size={13} /><span className="sr-only">Quitar categoría</span></button>}
          {(filters.min || filters.max) && <button onClick={() => update({ min: '', max: '' })}>{rangeError ? 'Revisar precio' : pricePreset ? pricePreset.label : `${filters.min ? formatPrice(filters.min) : '$0'} – ${filters.max ? formatPrice(filters.max) : 'sin límite'}`}<X size={13} /><span className="sr-only">Quitar precio</span></button>}
          <button className="catalog-reset" onClick={reset}>Limpiar filtros</button>
        </div>}
        {rangeError && <p role="alert" className="shop-form-error">{rangeError} Abre Filtros para corregirlo.</p>}
        {otherMatches > 0 && !isLoading && <p className="catalog-other-material">También hay {otherMatches} {otherMatches === 1 ? 'pieza' : 'piezas'} en {materialNames[otherMaterial]}. <button type="button" onClick={() => changeMaterial(otherMaterial)}>Ver en {materialNames[otherMaterial]}</button></p>}
      </section>

      {isLoading ? <section aria-label="Cargando catálogo" aria-busy="true" className="shop-product-grid">{Array.from({ length: 8 }, (_, index) => <ProductCardSkeleton key={index} />)}</section> : error ? null : filtered.length ? <section className="shop-product-grid" aria-label="Piezas del catálogo">{filtered.map((product, index) => <JewelryCard key={product.id} product={product} eager={index < 2} />)}</section> : <section className="catalog-empty"><Search size={30} strokeWidth={1} /><h2>{products.length ? 'Tu joya aún te espera' : 'Estamos preparando la colección'}</h2><p>{products.length ? 'Prueba otra palabra o ajusta los filtros para descubrir más piezas.' : 'Escríbenos y te ayudamos a encontrar una pieza para ti.'}</p>{hasFilters && <button className="shop-button" onClick={reset}>Ver todas las piezas</button>}<WhatsAppAdvisorButton message={'Hola, quiero ayuda para encontrar una joya.'} className="shop-text-link"><WhatsAppIcon size={17} />Pedir asesoría</WhatsAppAdvisorButton></section>}

      <aside className="catalog-concierge"><div className="concierge-icon"><WhatsAppIcon size={24} strokeWidth={1.3} /></div><div><h2>¿Te ayudamos a elegir?</h2><p>Cuéntanos qué buscas. Te acompañamos a encontrar la pieza y coordinamos tu compra por WhatsApp.</p></div><WhatsAppAdvisorButton message={'Hola, Alpez. Quiero ayuda para elegir una joya.'} className="shop-button shop-button-light">Conversemos <ArrowRight size={17} /></WhatsAppAdvisorButton></aside>

    </div>
  );
}
