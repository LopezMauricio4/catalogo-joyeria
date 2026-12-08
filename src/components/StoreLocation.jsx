import { ArrowUpRight, MapPin } from 'lucide-react';
import { WhatsAppIcon } from './SocialIcon';
import Reveal from './Reveal';
import WhatsAppAdvisorButton from './WhatsAppAdvisorButton';
import { business } from '../data/legal';

const area = encodeURIComponent(business.mapArea);
const embedUrl = `https://www.google.com/maps?q=${area}&z=15&output=embed`;
const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${area}`;

/** "Dónde estamos": the neighbourhood on a map, never an exact house. */
export default function StoreLocation() {
  return <Reveal as="section" className="store-location mx-auto max-w-7xl px-6 py-20" aria-labelledby="store-location-title">
    <div className="store-location-copy">
      <h2 id="store-location-title">Dónde estamos</h2>
      <p className="store-location-address"><MapPin size={18} aria-hidden="true" /><span>Barrio Abbas Turbay<br />Florencia, Caquetá</span></p>
      <p>Somos de Florencia. Escríbenos por WhatsApp y acordamos contigo la entrega o el envío de tu joya.</p>
      <div className="store-location-actions">
        <WhatsAppAdvisorButton message="Hola, Alpez. Quisiera coordinar la entrega de una joya en Florencia." className="shop-button"><WhatsAppIcon size={18} />Coordinar entrega</WhatsAppAdvisorButton>
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="shop-button shop-button-secondary">Abrir en Google Maps<ArrowUpRight size={17} aria-hidden="true" /></a>
      </div>
    </div>
    <div className="store-location-map">
      <iframe title="Mapa del barrio Abbas Turbay, Florencia, Caquetá" src={embedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
    </div>
  </Reveal>;
}
