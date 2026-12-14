// Shared figures for the admin screens: pesos without ",00"; when there are cents, always two digits.
const whole = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatCop = value => {
  const amount = Number(value) || 0;
  return (Math.round(amount * 100) % 100 === 0 ? whole : cents).format(amount);
};
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
/** A starting balance awaiting explicit assignment to an account. */
export const isWaiting = person => person.userId.startsWith('pending:');
