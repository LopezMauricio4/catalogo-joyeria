// Datos de contacto e identificación suministrados por el negocio.
const street = 'Calle 13 #5-2D';
const apartment = 'Apartamento 2';
const neighborhood = 'Altamira';
const city = 'Florencia, Caquetá, Colombia';
const addressLines = [street, apartment, `${neighborhood}, ${city}`];

export const business = {
  brand: 'ALPEZ Joyería',
  legalName: 'Mauricio López y Kevin Alirio Almario',
  responsiblePeople: [
    { name: 'Mauricio López', identification: 'C.C. 1116913651' },
    { name: 'Kevin Alirio Almario', identification: 'C.C. 1116913652' },
  ],
  nit: '',
  address: addressLines.join(', '),
  addressLines,
  city,
  mapAddress: [street, neighborhood, city].join(', '),
  email: 'alpezjoyeria@gmail.com',
  phone: '+57 310 575 8222',
  whatsappNumber: '573105758222',
};
export const PRIVACY_VERSION = '2026-09-30.2';
export const PRIVACY_PATH = '/politica-de-datos';
export const PRIVACY_CONSENT = 'Autorizo a ALPEZ Joyería a tratar mi nombre, correo y datos de cuenta para crear y administrar mi cuenta, atender mis solicitudes y gestionar las compras que solicite, según la Política de Tratamiento de Datos Personales.';
export const SIC_URL = 'https://www.sic.gov.co/';
