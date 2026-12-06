/** Props de accesibilidad de un campo según su error (y, si existe, su texto de ayuda). */
export const fieldProps = (errors, name, helpId) => {
  const ids = [helpId, errors[name] && `${name}-error`].filter(Boolean).join(' ');
  return { 'aria-invalid': errors[name] ? true : undefined, 'aria-describedby': ids || undefined };
};

/** Enfoca el primer campo con error, en el orden en que aparece en el formulario. */
export const focusFirstError = (form, errors) => {
  const first = Array.from(form?.elements || []).find(element => element.name && errors[element.name]);
  first?.focus();
  return Boolean(first);
};
