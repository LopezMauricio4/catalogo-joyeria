import { Children, useId } from 'react';

/** Admin form on a single page: every group of fields is visible, one after another, under its own title. */
export default function AdminFormSections({ labels, children }) {
  const id = useId();
  const panels = Children.toArray(children);
  return <div className="admin-form-sections">
    {panels.map((panel, index) => <section key={index} className="admin-form-panel" aria-labelledby={`${id}-section-${index}`}>
      <h3 id={`${id}-section-${index}`} className="admin-form-section-title">{labels[index]}</h3>
      {panel}
    </section>)}
  </div>;
}
