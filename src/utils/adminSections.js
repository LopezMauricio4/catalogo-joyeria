import { Gem, Package, ReceiptText, UsersRound, Wallet } from 'lucide-react';

/** The admin areas, in menu order: shared by the admin tabs and the hamburger menu. */
export const adminSections = [
  { to: '/admin/productos', label: 'Productos', Icon: Gem },
  { to: '/admin/inventario', label: 'Inventario', Icon: Package },
  { to: '/admin/ventas', label: 'Ventas', Icon: ReceiptText },
  { to: '/admin/finanzas', label: 'Finanzas', Icon: Wallet },
  { to: '/admin/control', label: 'Control', Icon: UsersRound },
];
