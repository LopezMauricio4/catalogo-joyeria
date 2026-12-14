import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { decodeProductCode } from './utils/whatsappGenerator';
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import FloatingWhatsApp from "./components/FloatingWhatsApp";
import CartDrawer from './components/CartDrawer';
import Home from "./pages/Home";
import { createProduct, updateProduct, deleteProduct, fetchProducts, setProductVisibility } from "./services/productApi";
import { mapSupabaseUser, signOut } from "./services/authApi";
import { clearDrafts } from "./utils/formDraft";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { useToast } from "./hooks/useToast";
import { rememberCatalog } from './utils/lastCatalog';
import useCart from './hooks/useCart';

const Catalog = lazy(() => import('./pages/Catalog'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const NewPasswordPage = lazy(() => import('./pages/NewPasswordPage'));
const Cart = lazy(() => import('./pages/Cart'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const GuaranteesPage = lazy(() => import('./pages/GuaranteesPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const AdminProductsPage = lazy(() => import('./pages/AdminProductsPage'));
const InventoryPage = lazy(() => import('./pages/InventoryPage'));
const SalesPage = lazy(() => import('./pages/SalesPage'));
const MoneyPage = lazy(() => import('./pages/MoneyPage'));
const ControlPage = lazy(() => import('./pages/ControlPage'));

function ShortProductRoute() {
  const { code } = useParams();
  const id = decodeProductCode(code);
  return id ? <Navigate to={`/producto/${id}`} replace /> : <NotFoundPage />;
}

function RouteScroll() {
  const location = useLocation();
  const positions = useRef(new Map());
  const catalogPositions = useRef(new Map());
  const previousPath = useRef(null);
  useLayoutEffect(() => {
    const original = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = original; };
  }, []);
  useLayoutEffect(() => {
    const { key, pathname, search } = location;
    const url = pathname + search;
    const initialRender = previousPath.current === null;
    if (!initialRender) {
      // Back from a piece or from the cart: the catalogue opens where the visitor left it.
      const returningToCatalog = pathname === '/catalogo' && (previousPath.current.startsWith('/producto/') || previousPath.current === '/carrito');
      const top = positions.current.get(key) ?? (returningToCatalog
        ? catalogPositions.current.get(url)
        : previousPath.current === pathname ? window.scrollY : 0) ?? 0;
      window.scrollTo({ top, behavior: 'instant' });
    }
    previousPath.current = pathname;
    if (pathname === '/catalogo') rememberCatalog(url);
    const remember = () => {
      const top = window.scrollY;
      positions.current.set(key, top);
      if (pathname === '/catalogo') catalogPositions.current.set(url, top);
    };
    // Let a newly loaded document paint before reading its layout.
    if (!initialRender) remember();
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [location]);
  return null;
}

function CatalogRefresh({ refresh }) {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!['/', '/catalogo', '/carrito'].includes(pathname) && !pathname.startsWith('/producto/')) return;
    let active = true;
    const update = () => { if (active && document.visibilityState === 'visible') refresh().catch(() => {}); };
    update();

    window.addEventListener('focus', update);
    return () => { active = false; window.removeEventListener('focus', update); };
  }, [pathname, refresh]);
  return null;
}

function App() {
  const [products, setProducts] = useState([]);
  const [productsError, setProductsError] = useState("");
  const cart = useCart(products);
  const refreshProducts = useCallback(async () => {
    const fresh = await fetchProducts();
    setProducts(fresh);
    setProductsError('');
    return fresh;
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [user, setUser] = useState({ role: "guest", userName: "" });
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const { showToast } = useToast();

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    // onAuthStateChange incluye INITIAL_SESSION: evita competir con getSession.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(mapSupabaseUser(session?.user));
      setAuthLoading(false);
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    fetchProducts().then((items) => {
      if (active) setProducts(items);
    }).catch((error) => {
      if (active) setProductsError(error.message);
    }).finally(() => {
      if (active) setIsLoadingProducts(false);
    });
    return () => { active = false; };
  }, [loadAttempt]);

  const handleSaveProduct = async (payload, editingId) => {
    const saved = editingId ? await updateProduct(editingId, payload) : await createProduct(payload);
    syncPublicProduct(saved);
    return saved;
  };
  const syncPublicProduct = (saved) => setProducts(items => saved.visible
    ? items.some(item => item.id === saved.id) ? items.map(item => item.id === saved.id ? saved : item) : [saved, ...items]
    : items.filter(item => item.id !== saved.id));
  const handleVisibility = async (id, visible) => {
    const saved = await setProductVisibility(id, visible);
    syncPublicProduct(saved);
    return saved;
  };
  const handleDeleteProduct = async (id) => {
    await deleteProduct(id);
    setProducts((items) => items.filter((item) => item.id !== id));
  };
  const handleLogout = async () => {
    clearDrafts();
    try { await signOut(); }
    catch (error) { showToast(error.message || "No se pudo cerrar sesión.", "error"); }
  };

  return (
    <Router>
      <RouteScroll />
      <CatalogRefresh refresh={refreshProducts} />
      <div className="min-h-screen bg-ivory text-[#18342d] antialiased">
        <a href="#main-content" className="skip-link">Saltar al contenido</a>
        <Navbar user={user} onLogout={handleLogout} searchOpen={searchOpen} setSearchOpen={setSearchOpen} cartCount={cart.count} />
        {productsError && <div role="alert" className="catalog-load-error"><p>No pudimos cargar el catálogo. Comprueba tu conexión e inténtalo de nuevo.</p><button type="button" onClick={() => { setProductsError(''); setIsLoadingProducts(true); setLoadAttempt(value => value + 1); }}>Reintentar</button></div>}
        <main id="main-content" tabIndex={-1} className="min-h-[calc(100svh-13rem)]">
          <Suspense fallback={<p className="p-8" role="status">Cargando página…</p>}>
            <Routes>
              <Route path="/" element={<Home products={products} isLoading={isLoadingProducts} error={productsError} />} />
              {/* Short links to share one material's catalogue; their preview comes from the built laminado.html / oro-18k.html. */}
              <Route path="/laminado" element={<Navigate to="/catalogo?material=laminado" replace />} />
              <Route path="/oro-18k" element={<Navigate to="/catalogo?material=oro-18k" replace />} />
              <Route path="/catalogo" element={<Catalog products={products} isLoading={isLoadingProducts} error={productsError} isSearching={searchOpen} />} />
              <Route path="/p/:code" element={<ShortProductRoute />} />
              <Route path="/producto/:id" element={isLoadingProducts ? <p className="p-8" role="status">Cargando producto…</p> : <ProductDetail products={products} error={productsError} cart={cart} />} />
              <Route path="/carrito" element={<Cart cart={cart} products={products} isLoading={isLoadingProducts} error={productsError} refreshProducts={refreshProducts} />} />
              <Route path="/garantias-y-cambios" element={<GuaranteesPage />} />
              <Route path="/politica-de-datos" element={<PrivacyPage />} />
              <Route path="/terminos-y-condiciones" element={<TermsPage />} />
              <Route path="/auth" element={authLoading ? <p className="p-8" role="status">Comprobando sesión…</p> : <AuthPage onLogin={setUser} user={user} />} />
              <Route path="/auth/nueva-contrasena" element={authLoading ? <p className="p-8" role="status">Comprobando enlace…</p> : <NewPasswordPage user={user} />} />
              <Route path="/admin/productos" element={authLoading ? <p className="p-8" role="status">Comprobando sesión…</p> : user.role === "admin" ? (
                <AdminProductsPage onSaveProduct={handleSaveProduct} onDeleteProduct={handleDeleteProduct} onVisibilityChange={handleVisibility} />
              ) : <Navigate to="/auth" replace />} />
              <Route path="/admin/inventario" element={authLoading ? <p className="p-8" role="status">Comprobando sesión…</p> : user.role === "admin" ? <InventoryPage /> : <Navigate to="/auth" replace />} />
              <Route path="/admin/ventas" element={authLoading ? <p className="p-8" role="status">Comprobando sesión…</p> : user.role === "admin" ? <SalesPage /> : <Navigate to="/auth" replace />} />
              <Route path="/admin/finanzas" element={authLoading ? <p className="p-8" role="status">Comprobando sesión…</p> : user.role === "admin" ? <MoneyPage /> : <Navigate to="/auth" replace />} />
              <Route path="/admin/control" element={authLoading ? <p className="p-8" role="status">Comprobando sesión…</p> : user.role === "admin" ? <ControlPage /> : <Navigate to="/auth" replace />} />
              <Route path="/admin/dinero" element={<Navigate to="/admin/finanzas" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        {!authLoading && user.role !== "admin" && <FloatingWhatsApp />}
        <CartDrawer cart={cart} products={products} isLoading={isLoadingProducts} error={productsError} refreshProducts={refreshProducts} />
      </div>
    </Router>
  );
}
export default App;
