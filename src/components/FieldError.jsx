/** Mensaje de validación bajo su campo; el campo lo enlaza con aria-describedby e indica aria-invalid (ver utils/fieldErrors). */
export default function FieldError({ id, message }) {
  if (!message) return null;
  return <span id={id} className="admin-field-error">{message}</span>;
}
