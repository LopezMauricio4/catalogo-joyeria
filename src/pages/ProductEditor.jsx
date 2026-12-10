import { useEffect, useRef, useState } from "react";
import { useDraftState } from "../hooks/useDraftState";
import { clearDrafts, readDraft, writeDraft } from "../utils/formDraft";
import { ArrowLeft, Loader2, Save, Star } from "lucide-react";
import { useToast } from "../hooks/useToast";
import { categories, materialLabels } from "../data/mockProducts";
import AdminFormSections from '../components/AdminFormSections';
import AdminNavigation from '../components/AdminNavigation';
import FieldError from '../components/FieldError';
import { fieldProps, focusFirstError } from '../utils/fieldErrors';
import ProductGalleryEditor from '../components/ProductGalleryEditor';
import { imageOrder } from '../utils/imageOrder';
import { disclosureFeatures, readProductDisclosure } from '../utils/productDisclosure';
import { prepareProductImages } from '../utils/productUpload';


const emptyProduct = {
  id: "",
  name: "",
  material: "oro-18k",
  category: "anillos",
  price: "",
  featured: false,
  image: "",
  description: "",
  features: "",
  composition: '',
  measurements: '',
};

const ProductEditor = ({ onSaveProduct, onCancel, product }) => {
  const { showToast } = useToast();
  const [initialForm] = useState(() => product ? { ...product, image: '', price: String(product.price), ...readProductDisclosure(product.features) } : emptyProduct);
  const editingId = product?.id;
  const draftKey = `product:${editingId || 'new'}`;
  const [form, setForm] = useDraftState(`${draftKey}:form`, initialForm);
  const needsMeasurements = ['cadenas', 'pulseras'].includes(form.category);
  const formRef = useRef(null);

  const [startGallery] = useState(() => [...new Set([product?.image, ...(product?.images || [])].filter(Boolean))].map((src, index) => ({ id: 'existing:' + index, src })));
  const initialGallery = startGallery.map(image => image.id).join('|');
  // Photos already uploaded keep their order in the draft; files picked from the phone cannot be kept.
  const [gallery, setGallery] = useState(() => readDraft(`${draftKey}:gallery`) ?? startGallery);
  useEffect(() => {
    const kept = gallery.filter(image => image.src);
    if (kept.map(image => image.id).join('|') === initialGallery) clearDrafts(`${draftKey}:gallery`);
    else writeDraft(`${draftKey}:gallery`, kept);
  }, [gallery, draftKey, initialGallery]);
  const selectedFiles = gallery.filter(image => image.file).map(image => image.file);
  const existingImages = gallery.filter(image => image.src).map(image => image.src);
  const originalImages = [...new Set([product?.image, ...(product?.images || [])].filter(Boolean))];
  const linkedImageCount = form.image.trim() && !existingImages.includes(form.image.trim()) ? 1 : 0;
  const imageCount = existingImages.length + selectedFiles.length + linkedImageCount;
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [errors, setErrors] = useState({});
  const price = Number(form.price);
  const validPrice = form.price !== '' && Number.isFinite(price) && price > 0;
  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm) || gallery.map(image => image.id).join('|') !== initialGallery;

  const clearError = name => setErrors(current => (current[name] ? { ...current, [name]: '' } : current));
  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === "checkbox" ? checked : value }));
    clearError(name);
  };
  // Salir sin guardar pide confirmación cuando hay cambios escritos.
  const leave = () => {
    if (isSaving) return;
    if (!dirty || window.confirm('¿Descartar los cambios del producto? Se perderá lo que escribiste.')) onCancel();
  };

  const handleFileChange = (event) => {
    const files = Array.from(event.target.files || []);
    // El estado es la selección definitiva que se envía; permite volver a elegir una foto quitada.
    event.target.value = '';
    if (!files.length) return;
    const newFiles = files.filter(file => !selectedFiles.some(existing => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified));
    if (imageCount + newFiles.length > 5) { setErrors(current => ({ ...current, images: "El producto puede tener hasta 5 imágenes. Quita alguna antes de agregar más." })); return; }
    if (newFiles.some(file => !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setErrors(current => ({ ...current, images: 'Usa imágenes JPG, PNG, WEBP o AVIF de máximo 5 MB cada una.' })); return;
    }
    clearError('images'); setGallery(current => [...current, ...newFiles.map(file => ({ id: 'new:' + crypto.randomUUID(), file }))]);
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Escribe el nombre de la pieza.';
    if (!form.description.trim()) next.description = 'Escribe una descripción breve de la pieza.';
    if (!validPrice) next.price = form.price === '' ? 'Indica el precio final de la pieza.' : 'El precio debe ser mayor que cero.';
    if (needsMeasurements && !form.measurements.trim()) next.measurements = 'Indica las medidas y tallas de la cadena o pulsera.';
    if (imageCount > 5) next.images = 'El producto puede tener hasta 5 imágenes. Quita alguna antes de guardar.';
    else if (!imageCount) next.images = 'Conserva o agrega al menos una imagen del producto.';
    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    setFormError("");

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { focusFirstError(formRef.current, nextErrors); return; }

    const productPayload = new FormData();
    productPayload.append("name", form.name.trim());
    productPayload.append("description", form.description.trim());
    productPayload.append("price", String(price));
    productPayload.append("material", form.material);
    productPayload.append("category", form.category);

    productPayload.append("featured", String(form.featured));
    if (editingId) productPayload.append('removedImages', JSON.stringify(originalImages.filter(src => !existingImages.includes(src))));
    disclosureFeatures({ ...form, measurements: needsMeasurements ? form.measurements : '' }).forEach(feature => productPayload.append('features', feature));

    if (form.image && form.image.trim()) {
      productPayload.append("image", form.image.trim());
    }

    try {
      setIsSaving(true);
      const files = await prepareProductImages(selectedFiles);
      files.forEach(file => productPayload.append('imagenes', file));
      productPayload.append('imageOrder', JSON.stringify([...imageOrder(gallery), ...(linkedImageCount ? [form.image.trim()] : [])]));
      await onSaveProduct(productPayload, editingId);
      showToast(editingId ? "Producto actualizado" : "Producto creado", "success");
      onCancel();
    } catch (error) {
      setFormError(error.message || "No se pudo guardar el producto.");
      showToast(error.message || "No se pudo guardar el producto.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="product-editor-page product-editor-compact mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <AdminNavigation />
      <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1>
            {editingId ? 'Editar producto' : 'Agregar producto'}
          </h1>
        </div>
        <button type="button" disabled={isSaving} onClick={leave} className="admin-text-link">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver a administración
        </button>
      </div>

      <div className="max-w-4xl">
        <section className="product-editor-card">
          {editingId && <p className="product-editor-note">{product.visible ? "Visible en el catálogo." : "Oculto: guardar cambios no lo publicará."}</p>}
          <form ref={formRef} onSubmit={handleSubmit} noValidate><fieldset disabled={isSaving} className="product-editor-fields">
<AdminFormSections labels={["Datos básicos", "Categoría y precio", "Fotos"]}><div>
            <div className="product-editor-section">
            <div className="grid gap-5 md:grid-cols-2">
              <label className="product-editor-field">
                Nombre
                <input
                  required name="name"
                  value={form.name}
                  onChange={handleChange}
                  maxLength={150}
                  autoComplete="off"
                  placeholder="Ej. Anillo Aurora"
                  {...fieldProps(errors, 'name')}
                />
                <FieldError id="name-error" message={errors.name} />
              </label>
            </div>
            </div>

            <div className="product-editor-section">
            <label className="product-editor-field">
              Descripción
              <textarea
                required name="description"
                value={form.description}
                onChange={handleChange}
                rows="2"
                placeholder="Describe la pieza..."
                {...fieldProps(errors, 'description')}
              />
              <FieldError id="description-error" message={errors.description} />
            </label>

            <label className="product-editor-field">
              <span>Características <span className="admin-optional">(opcional)</span></span>
              <textarea
                name="features"
                value={form.features}
                onChange={handleChange}
                rows="2"
                placeholder="18 kilates, Acabado brillante, Diseño atemporal"
              />
            </label>
            </div>


</div><div>
            <div className="product-editor-section">
            <div className="grid gap-5 md:grid-cols-2">
              <label className="product-editor-field">
                Categoría
                <select
                  name="category"
                  value={form.category}
                  onChange={handleChange}
                >
                  {categories.map((category) => (
                    <option key={category.key} value={category.key}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="product-editor-field">
                Material
                <select
                  name="material"
                  value={form.material}
                  onChange={handleChange}
                >
                  <option value="oro-18k">{materialLabels["oro-18k"]}</option>
                  <option value="laminado">{materialLabels.laminado}</option>
                </select>
              </label>
            </div>


            {needsMeasurements && <div className="grid gap-5 md:grid-cols-2">
              <label className="product-editor-field">Medidas y tallas
                <input required name="measurements" value={form.measurements} onChange={handleChange} placeholder="Ej. longitud 18 cm, grosor 3 mm" {...fieldProps(errors, 'measurements')} />
                <FieldError id="measurements-error" message={errors.measurements} />
              </label>
            </div>}
            </div>

            <section className="product-editor-section">
<div className="product-final-price">              <label className="product-editor-field">
              Precio final de la pieza (COP, impuestos incluidos)
                <input
                  required name="price"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  value={form.price}
                  onChange={handleChange}
                  placeholder="Ej. 250000"
                  {...fieldProps(errors, 'price')}
                />
                <FieldError id="price-error" message={errors.price} />
              </label></div>
              <label className="inventory-active-toggle">
                <input name="featured" type="checkbox" checked={form.featured} onChange={handleChange} />
                <span><strong><Star className="inline h-4 w-4 text-gold-500" aria-hidden="true" /> Destacado</strong></span>
              </label>
</section>
</div><div>
            <div className="product-editor-section">
            <label className="product-editor-field">
              <span>{editingId ? 'Agregar imagen por URL' : 'Imagen por URL'} <span className="admin-optional">(opcional)</span></span>
              <input
                name="image"
                type="url"
                inputMode="url"
                value={form.image}
                onChange={handleChange}
                placeholder="https://images.unsplash.com/..."
              />
            </label>

            <label className="product-editor-field">
              Imágenes del producto (máximo 5)
              <input
                name="images"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                onChange={handleFileChange}
                className="product-editor-file-input block w-full"
                {...fieldProps(errors, 'images', 'images-count')}
              />
            </label>
            {gallery.length > 0 && <ProductGalleryEditor images={gallery} onChange={updater => { setGallery(updater); clearError('images'); }} />}
            <FieldError id="images-error" message={errors.images} />
            <p id="images-count" className="text-sm text-ink-muted" role="status">{imageCount}/5 imágenes en el producto.</p>
            </div>

</div></AdminFormSections>
            {formError && (
              <p role="alert" className="product-editor-error">
                {formError}
              </p>
            )}

            <div className="product-editor-actions">
              <button
                type="submit"
                disabled={isSaving}
                className="luxury-btn luxury-btn-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                {isSaving ? 'Guardando…' : editingId ? "Guardar cambios" : "Crear producto"}
              </button>

              <button type="button" onClick={leave} disabled={isSaving} className="luxury-btn luxury-btn-secondary">
                Cancelar
              </button>
            </div>
          </fieldset></form>
        </section>

      </div>
    </section>
  );
};

export default ProductEditor;
