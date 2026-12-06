import type { Lang } from '../../../scripts/lib/brief.ts';

const pt = {
  htmlLang: 'pt-BR',
  nav: { menu: 'Cardápio', services: 'Serviços', about: 'Sobre', contact: 'Contato', hours: 'Horários' },
  book: 'Reservar mesa', bookShort: 'Reservar', bookGeneric: 'Agendar', order: 'Encomendar', call: 'Ligar', whatsapp: 'WhatsApp', route: 'Como chegar',
  seeMenu: 'Ver cardápio', seeServices: 'Ver serviços', fullMenu: 'Cardápio completo',
  why: 'Por que vir aqui', hoursTitle: 'Horários e endereço', hoursUnknown: 'Horários a confirmar',
  mapLoad: 'Mostrar mapa', mapNote: 'O mapa é carregado do Google ao clicar.',
  contactTitle: 'Fale com a gente', contactIntro: 'Mande sua mensagem – respondemos o quanto antes.',
  form: { name: 'Seu nome', phone: 'Telefone / WhatsApp', date: 'Data', people: 'Pessoas', message: 'Mensagem', send: 'Enviar mensagem', consent: 'Ao enviar, você concorda com a nossa política de privacidade.' },
  closingTitle: 'Te esperamos', closingText: 'Reserve agora e garanta seu lugar.',
  privacy: 'Política de privacidade', rights: 'Todos os direitos reservados.',
  previewBadge: (n: string) => `Prévia de site criada para ${n}`,
  previewNote: 'Esta é uma prévia não oficial. Imagens ilustrativas.',
  previewBy: 'Feita por',
  aiImages: 'Imagens ilustrativas geradas por IA',
  waBookingText: (n: string) => `Olá ${n}! Gostaria de reservar uma mesa.`,
  waContactText: (n: string) => `Olá ${n}!`,
  menuAll: 'Ver tudo',
  findUs: 'Onde estamos',
  followUs: 'Siga',
};

const en: typeof pt = {
  ...pt,
  htmlLang: 'en',
  nav: { menu: 'Menu', services: 'Services', about: 'About', contact: 'Contact', hours: 'Hours' },
  book: 'Book a table', bookShort: 'Book', bookGeneric: 'Book', order: 'Order', call: 'Call', whatsapp: 'WhatsApp', route: 'Directions',
  seeMenu: 'See the menu', seeServices: 'See services', fullMenu: 'Full menu',
  why: 'Why come here', hoursTitle: 'Hours & location', hoursUnknown: 'Hours to be confirmed',
  mapLoad: 'Show map', mapNote: 'The map loads from Google when you click.',
  contactTitle: 'Get in touch', contactIntro: 'Send us a message – we reply as soon as we can.',
  form: { name: 'Your name', phone: 'Phone', date: 'Date', people: 'Guests', message: 'Message', send: 'Send message', consent: 'By sending you agree to our privacy policy.' },
  closingTitle: 'See you soon', closingText: 'Book now and save your spot.',
  privacy: 'Privacy policy', rights: 'All rights reserved.',
  previewBadge: (n: string) => `Website preview made for ${n}`,
  previewNote: 'This is an unofficial preview. Illustrative images.',
  previewBy: 'Made by',
  aiImages: 'Illustrative AI-generated images',
  waBookingText: (n: string) => `Hi ${n}! I'd like to book a table.`,
  waContactText: (n: string) => `Hi ${n}!`,
  menuAll: 'See all', findUs: 'Find us', followUs: 'Follow',
};

const de: typeof pt = {
  ...en,
  htmlLang: 'de',
  nav: { menu: 'Speisekarte', services: 'Leistungen', about: 'Über uns', contact: 'Kontakt', hours: 'Öffnungszeiten' },
  book: 'Tisch reservieren', bookShort: 'Reservieren', bookGeneric: 'Termin', order: 'Bestellen', call: 'Anrufen', route: 'Route',
  seeMenu: 'Zur Speisekarte', seeServices: 'Leistungen ansehen', fullMenu: 'Ganze Speisekarte',
  why: 'Warum zu uns', hoursTitle: 'Öffnungszeiten & Anfahrt', hoursUnknown: 'Öffnungszeiten folgen',
  mapLoad: 'Karte anzeigen', mapNote: 'Die Karte wird erst beim Klick von Google geladen.',
  contactTitle: 'Kontakt', contactIntro: 'Schreiben Sie uns – wir melden uns schnell.',
  form: { name: 'Name', phone: 'Telefon', date: 'Datum', people: 'Personen', message: 'Nachricht', send: 'Absenden', consent: 'Mit dem Absenden stimmen Sie der Datenschutzerklärung zu.' },
  closingTitle: 'Bis bald', closingText: 'Jetzt reservieren.',
  privacy: 'Datenschutz', rights: 'Alle Rechte vorbehalten.',
  previewBadge: (n: string) => `Website-Vorschau für ${n}`,
  previewNote: 'Inoffizielle Vorschau. Beispielbilder.',
  previewBy: 'Erstellt von', aiImages: 'KI-generierte Beispielbilder',
  waBookingText: (n: string) => `Hallo ${n}, ich möchte einen Tisch reservieren.`,
  waContactText: (n: string) => `Hallo ${n}!`, menuAll: 'Alle ansehen', findUs: 'Anfahrt', followUs: 'Folgen',
};

export function t(lang: Lang) {
  return lang === 'en' ? en : lang === 'de' ? de : pt;
}
