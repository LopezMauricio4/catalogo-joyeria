const quantity = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });

export function inventoryName(item) {
  const size = String(item.size ?? '').trim();
  const sizeUnits = { gramo: 'g', metro: 'm', milimetro: 'mm' };
  const sizeLabel = size && /^#?\s*\d+(?:[.,]\d+)?$/.test(size)
    ? `${size.replace(/^#\s*/, '')} ${item.category === 'balines' ? 'mm' : sizeUnits[item.unit] || ''}`.trim()
    : size;
  // Skip a size the name already states ("Topo pequeño" + "pequeño" stays "Topo pequeño").
  const fold = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim().split(/\s+/).join(' ');
  const sizeInName = sizeLabel && ` ${fold(item.name)} `.includes(` ${fold(sizeLabel)} `);
  // The size goes right after the name ("Balín diamantado 4 mm"); length and thickness keep "de".
  const measurements = [
    Number(item.lengthCm) > 0 && `${quantity.format(Number(item.lengthCm))} cm de longitud`,
    Number(item.thicknessMm) > 0 && `${quantity.format(Number(item.thicknessMm))} mm de grosor`,
  ].filter(Boolean).join(' y ');
  return `${item.name}${sizeLabel && !sizeInName ? ` ${sizeLabel}` : ''}${measurements ? ` de ${measurements}` : ''}`;
}
