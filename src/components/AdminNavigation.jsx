import { NavLink } from 'react-router-dom';
import { adminSections } from '../utils/adminSections';
import '../styles/admin-workspace.css';

/** Section tabs on tablet and desktop; on phones the same links live in the hamburger menu. */
export default function AdminNavigation() {
  return <nav className="admin-module-nav" aria-label="Secciones de administración">
    {adminSections.map(({ to, label, Icon }) => <NavLink key={to} to={to}><Icon size={20} aria-hidden="true" /><span>{label}</span></NavLink>)}
  </nav>;
}
