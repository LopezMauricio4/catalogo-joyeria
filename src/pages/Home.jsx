import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import JewelryCard from "../components/JewelryCard";
import ProductImage from "../components/ProductImage";
import InstagramProfile from '../components/InstagramProfile';
import TikTokProfile from '../components/TikTokProfile';
import ProductCardSkeleton from "../components/ProductCardSkeleton";
import Reveal from "../components/Reveal";
import useDocumentMeta from "../hooks/useDocumentMeta";
import { categories } from "../data/mockProducts";
import { categoriesWithProducts } from "../utils/catalog";
import WhatsAppAdvisorButton from "../components/WhatsAppAdvisorButton";
import StoreLocation from "../components/StoreLocation";

const materials = [
  {
    key: "oro-18k",
    title: "Oro 18k",
    image: "/images/material-oro-18k-v3.webp",
    imageSmall: "/images/material-oro-18k-v3-600.webp",
    description:
      "Descubre nuestras joyas en oro 18k y encuentra una pieza especial para ti.",
  },
  {
    key: "laminado",
    title: "Oro laminado 18k",
    image: "/images/material-laminado-v3.webp",
    imageSmall: "/images/material-laminado-v3-600.webp",
    description:
      "Diseños con acabado en oro laminado 18k para combinar con tu estilo.",
  },
];

// isLoading: true mientras App.jsx espera la respuesta de la API (opcional).
const Home = ({ products, isLoading = false, error = '' }) => {
  useDocumentMeta({});
  const whatsappMessage = "Hola, quiero una asesoría para elegir una joya.";
  // "Explorar joyas" baja a las colecciones, donde se elige entre oro 18k y oro laminado.
  const exploreCollections = event => {
    const target = document.getElementById('colecciones');
    if (!target) return;
    event.preventDefault();
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Centre the heading and both collections on screen (the header hides while scrolling down);
    // if they do not fit, start at the heading.
    const first = target.firstElementChild.getBoundingClientRect();
    const last = target.lastElementChild.getBoundingClientRect();
    const gap = Math.max(16, (window.innerHeight - (last.bottom - first.top)) / 2);
    window.scrollTo({ top: window.scrollY + first.top - gap, behavior: smooth ? 'smooth' : 'auto' });
    target.focus({ preventScroll: true });
  };

  // Favoritas: primero las marcadas como destacadas en el panel y luego las más recientes,
  // para que la fila siempre tenga 4 piezas aunque haya pocas destacadas.
  const newest = [...products].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  const showcaseProducts = [...new Map([...products.filter(product => product.featured), ...newest].map(product => [product.id, product])).values()].slice(0, 4);
  // Each collection lists its own jewel types with their real counts, as the catalogue shows them.
  const collectionTypes = material => categoriesWithProducts(categories, products, material).map(category => ({
    ...category,
    count: products.filter(product => product.material === material && product.category === category.key).length,
  }));

  return (
    <div className="home-storefront bg-ivory text-ink-soft">
      {/* Hero */}
      <section className="home-hero-screen">
        <div className="home-hero-visual">
          <ProductImage
            src="/images/inicio-alpez-v2.webp"
            srcSet="/images/inicio-alpez-v2-800.webp 800w, /images/inicio-alpez-v2.webp 1600w"
            sizes="(max-width: 767px) 125vw, 55vw"
            alt="Manilla de cordón verde con balines de oro sobre una caja marfil"
            width={1600}
            height={1600}
            eager
            fetchPriority="high"
          />
        </div>

        <div className="home-hero-content">
          <div className="home-hero-copy">
            <p className="home-hero-eyebrow">Alpez Joyería</p>
            <h1>Una joya para<br />cada momento.</h1>
            <p>Oro 18k y oro laminado 18k, hechos para ti.</p>

            <div className="home-hero-actions">
              <a href="#colecciones" className="luxury-btn luxury-btn-primary" onClick={exploreCollections}>
                Explorar joyas
              </a>
              <WhatsAppAdvisorButton message={whatsappMessage} className="shop-text-link">
                Asesoría personalizada <ArrowRight size={16} />
              </WhatsAppAdvisorButton>
            </div>
          </div>
        </div>
      </section>

      {/* Materiales */}
      <Reveal as="section" id="colecciones" tabIndex={-1} className="home-material-section mx-auto max-w-7xl px-6 py-20">
        <div className="home-material-heading">
          <h2>Nuestras colecciones</h2>
          <p>Explora nuestras dos colecciones: oro 18k y oro laminado 18k. Selecciona una para descubrir sus piezas.</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          {materials.map((material) => {
            const collectionUrl = `/catalogo?material=${material.key}`;
            const types = collectionTypes(material.key);
            const total = types.reduce((sum, type) => sum + type.count, 0);
            return (
              <article key={material.key} className="home-material-photo-card" data-material={material.key}>
                {/* La foto repite el enlace del título; se oculta a lectores y al tabulador. */}
                <Link to={collectionUrl} className="home-material-photo" tabIndex={-1} aria-hidden="true">
                  <img src={material.image} srcSet={`${material.imageSmall} 600w, ${material.image} 1200w`} sizes="(max-width: 600px) 100vw, (max-width: 767px) 112px, 40vw" alt="" loading="lazy" decoding="async" width="1200" height="1200" />
                </Link>
                <div className="home-material-card-copy">
                  <h3><Link to={collectionUrl}>{material.title}</Link></h3>
                  <p>{material.description}</p>
                  {types.length > 0 && <ul className="home-material-types" aria-label={`Tipos de joya en ${material.title}`}>
                    {types.map(type => <li key={type.key}><Link to={`${collectionUrl}&categoria=${type.key}`} aria-label={`${type.label}, ${type.count} ${type.count === 1 ? "pieza" : "piezas"}`}>{type.label}<span aria-hidden="true">{type.count}</span></Link></li>)}
                  </ul>}
                  <Link to={collectionUrl} className="home-material-card-action">Ver colección{total > 0 && ` (${total})`} <ArrowRight size={16} aria-hidden="true" /></Link>
                </div>
              </article>
            );
          })}
        </div>
      </Reveal>

      {/* Destacados */}
      {!error && <Reveal as="section" className="home-featured mx-auto max-w-7xl px-6 py-20">
        <div className="mb-10 flex items-center justify-between gap-4">
          <div>
            <h2 className="mt-3 text-4xl font-light tracking-tight text-ink">Nuestras favoritas</h2>
          </div>
          <Link to="/catalogo" className="shop-text-link">
            Ver todo <ArrowRight size={15} />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <ProductCardSkeleton key={index} />
            ))}
          </div>
        ) : showcaseProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {showcaseProducts.map((product) => (
              <JewelryCard key={product.id} product={product} sizes="(max-width: 1023px) 48vw, (max-width: 1439px) 24vw, 340px" />
            ))}
          </div>
        ) : (
          <div className="home-empty">
            <p>Estamos preparando la colección. Escríbenos y te ayudamos a elegir tu próxima joya.</p>
            <WhatsAppAdvisorButton message={whatsappMessage} className="shop-text-link">Pedir asesoría <ArrowRight size={16} aria-hidden="true" /></WhatsAppAdvisorButton>
          </div>
        )}
      </Reveal>}

      <Reveal as="section" className="home-service-section mx-auto max-w-7xl px-6 py-20">
        <div className="home-material-heading"><h2>Elige con confianza</h2></div>
        <div className="home-services">
          <article><h3>Atención personal</h3><p>Te ayudamos a elegir y confirmamos disponibilidad por WhatsApp.</p><WhatsAppAdvisorButton message={whatsappMessage}>Hablar con Alpez <ArrowRight size={16} aria-hidden="true" /></WhatsAppAdvisorButton></article>
          <article><h3>Garantía de tu pieza</h3><p>Consulta la cobertura y los cuidados según el material de tu joya.</p><Link to="/garantias-y-cambios">Conocer la garantía <ArrowRight size={16} aria-hidden="true" /></Link></article>
          <article><h3>Entrega coordinada</h3><p>Acordamos contigo las opciones de entrega y el total antes de confirmar.</p><WhatsAppAdvisorButton message={'Hola, Alpez. Quisiera conocer las opciones de entrega para mi pedido.'}>Consultar entrega <ArrowRight size={16} aria-hidden="true" /></WhatsAppAdvisorButton></article>
        </div>
      </Reveal>

      <div className="social-profiles">
        <InstagramProfile />
        <TikTokProfile />
      </div>

      <StoreLocation />

    </div>
  );
};

export default Home;
