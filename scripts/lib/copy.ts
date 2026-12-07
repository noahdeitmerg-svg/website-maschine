// Default, neutral copy per category – used when the research step has nothing better.
// All of it is our own text (rule 4).
import type { Category, Lang } from './brief.ts';

type Copy = { tagline: string; intro: string; highlights: { title: string; text: string }[] };
type Step = { title: string; text: string };

const PT: Record<Category, Copy> = {
  restaurant: {
    tagline: 'Cozinha de verdade, do jeito que Recife gosta',
    intro: 'Pratos feitos com cuidado, ambiente acolhedor e atendimento de casa. Veja o cardápio, os horários e reserve sua mesa em poucos toques.',
    highlights: [
      { title: 'Ingredientes frescos', text: 'Compras diárias e preparo na hora, sem atalhos.' },
      { title: 'Reserva fácil', text: 'Chame no WhatsApp e garanta sua mesa em segundos.' },
      { title: 'Para todas as ocasiões', text: 'Almoço rápido, jantar a dois ou mesa grande com a família.' },
    ],
  },
  cafe: {
    tagline: 'Café bem tirado e um lugar bom para ficar',
    intro: 'Cafés especiais, doces da casa e um cantinho tranquilo no bairro. Confira o cardápio e os horários antes de passar por aqui.',
    highlights: [
      { title: 'Café especial', text: 'Grãos selecionados e preparo com atenção em cada xícara.' },
      { title: 'Feito aqui', text: 'Bolos, salgados e doces preparados todos os dias.' },
      { title: 'Para levar ou ficar', text: 'Peça pelo WhatsApp e retire sem fila.' },
    ],
  },
  bakery: {
    tagline: 'Pão quentinho todos os dias',
    intro: 'Pães, bolos e salgados preparados diariamente. Veja o que sai do forno, os horários e encomende pelo WhatsApp.',
    highlights: [
      { title: 'Fornadas diárias', text: 'Pão fresco desde cedo, todos os dias.' },
      { title: 'Encomendas', text: 'Bolos e salgados para festas e reuniões.' },
      { title: 'Pertinho de você', text: 'Atendimento rápido no balcão ou para levar.' },
    ],
  },
  bar: {
    tagline: 'Boa música, bebida gelada e gente boa',
    intro: 'Petiscos, drinks e o clima certo para encontrar os amigos. Veja o cardápio e a programação da semana.',
    highlights: [
      { title: 'Drinks da casa', text: 'Clássicos e criações próprias.' },
      { title: 'Petiscos', text: 'Para dividir na mesa.' },
      { title: 'Reserve', text: 'Grupos grandes? Chame no WhatsApp.' },
    ],
  },
  salon: {
    tagline: 'Cuidado de verdade, com hora marcada',
    intro: 'Profissionais experientes e atendimento sem pressa. Veja os serviços e agende seu horário pelo WhatsApp.',
    highlights: [
      { title: 'Agendamento fácil', text: 'Marque em segundos pelo WhatsApp.' },
      { title: 'Equipe experiente', text: 'Atendimento personalizado do começo ao fim.' },
      { title: 'Ambiente acolhedor', text: 'Um momento só seu, sem correria.' },
    ],
  },
  workshop: {
    tagline: 'Seu carro em boas mãos',
    intro: 'Diagnóstico honesto, orçamento claro e serviço bem feito. Peça seu orçamento pelo WhatsApp.',
    highlights: [
      { title: 'Orçamento claro', text: 'Você sabe o que será feito antes de começar.' },
      { title: 'Fale direto com a oficina', text: 'Tire dúvidas pelo WhatsApp, sem enrolação.' },
      { title: 'Prazo combinado', text: 'Você recebe uma previsão antes de deixar o carro.' },
    ],
  },
  clinic: {
    tagline: 'Atendimento cuidadoso, perto de você',
    intro: 'Profissionais qualificados e um ambiente acolhedor. Veja as especialidades e agende sua consulta.',
    highlights: [
      { title: 'Agendamento simples', text: 'Marque pelo WhatsApp ou telefone.' },
      { title: 'Atendimento humano', text: 'Tempo para ouvir e explicar com calma.' },
      { title: 'Localização fácil', text: 'Acesso prático no bairro.' },
    ],
  },
  shop: {
    tagline: 'Tudo o que você procura, com atendimento de perto',
    intro: 'Produtos selecionados e atendimento atencioso. Veja o que temos e fale com a gente pelo WhatsApp.',
    highlights: [
      { title: 'Seleção cuidadosa', text: 'Produtos escolhidos a dedo.' },
      { title: 'Atendimento próximo', text: 'Tire dúvidas pelo WhatsApp.' },
      { title: 'Retire na loja', text: 'Reserve e busque quando quiser.' },
    ],
  },
  trades: {
    tagline: 'Serviço bem feito, no prazo combinado',
    intro: 'Atendimento direto, preço combinado antes e trabalho bem feito. Peça seu orçamento sem compromisso.',
    highlights: [
      { title: 'Orçamento pelo WhatsApp', text: 'Envie fotos do serviço e receba um retorno.' },
      { title: 'Pontualidade', text: 'Chegamos no horário combinado.' },
      { title: 'Na sua região', text: 'Atendimento no bairro e arredores.' },
    ],
  },
};

const EN_RESTAURANT: Copy = {
  tagline: 'Honest food, made with care',
  intro: 'Fresh dishes, a warm room and friendly service. See the menu, opening hours and book a table in a few taps.',
  highlights: [
    { title: 'Fresh ingredients', text: 'Bought daily, cooked to order.' },
    { title: 'Easy booking', text: 'Message us and your table is set.' },
    { title: 'Any occasion', text: 'Quick lunch, dinner for two or a big family table.' },
  ],
};

// German default copy. Only describes how to reach and use the shop – no claims about quality or origin (rule 5).
const h = (title: string, text: string) => ({ title, text });
const DE: Record<Category, Copy> = {
  restaurant: { tagline: 'Essen gehen, ohne lange zu suchen', intro: 'Speisekarte, Öffnungszeiten und Reservierung auf einen Blick. Ein Anruf genügt, und der Tisch ist gebucht.',
    highlights: [h('Karte vorab ansehen', 'Gerichte und Preise stehen hier, bevor Sie losgehen.'), h('Tisch reservieren', 'Kurz anrufen oder das Formular nutzen.'), h('Für jede Runde', 'Mittagstisch, Abendessen zu zweit oder die große Familienfeier.')] },
  cafe: { tagline: 'Kaffee, Kuchen und ein Platz zum Bleiben', intro: 'Hier stehen Karte, Öffnungszeiten und der Weg zu uns. Schauen Sie kurz rein, bevor Sie vorbeikommen.',
    highlights: [h('Karte mit Preisen', 'Kaffee, Kuchen und Frühstück auf einen Blick.'), h('Öffnungszeiten', 'Immer aktuell, auch an Feiertagen.'), h('Hinkommen', 'Adresse und Route mit einem Tipp aufs Handy.')] },
  bakery: { tagline: 'Brot und Brötchen, jeden Morgen frisch aus dem Ofen', intro: 'Was es heute gibt, wann wir öffnen und wie Sie vorbestellen: alles auf einer Seite.',
    highlights: [h('Sortiment', 'Brot, Brötchen, Kuchen und Snacks.'), h('Vorbestellen', 'Für Feiern oder das Wochenende telefonisch bestellen.'), h('Öffnungszeiten', 'Auch für sonntags und Feiertage.')] },
  bar: { tagline: 'Ein Abend mit guten Getränken und guten Leuten', intro: 'Karte, Öffnungszeiten und Termine der Woche. Für größere Runden einfach kurz Bescheid geben.',
    highlights: [h('Getränkekarte', 'Klassiker und Eigenes, mit Preisen.'), h('Termine', 'Was diese Woche los ist.'), h('Reservieren', 'Für Gruppen einen Tisch freihalten lassen.')] },
  salon: { tagline: 'Ihr Termin, ohne Wartezeit', intro: 'Leistungen und Preise ansehen, anrufen, Termin haben. So einfach soll es sein.',
    highlights: [h('Leistungen mit Preisen', 'Sie wissen vorher, was es kostet.'), h('Termin vereinbaren', 'Ein kurzer Anruf genügt.'), h('Zeit für Sie', 'Beratung vor dem ersten Schnitt.')] },
  workshop: { tagline: 'Ihr Auto in guten Händen', intro: 'Problem schildern, Kostenvoranschlag bekommen, Termin ausmachen. Sie entscheiden, bevor etwas gemacht wird.',
    highlights: [h('Kostenvoranschlag', 'Erst der Preis, dann die Arbeit.'), h('Direkter Draht', 'Sie sprechen mit der Werkstatt, nicht mit einer Hotline.'), h('Fester Termin', 'Sie wissen, wann Ihr Auto fertig ist.')] },
  clinic: { tagline: 'Gut erreichbar, gut aufgehoben', intro: 'Sprechzeiten, Leistungen und der Weg zur Praxis. Termine vereinbaren Sie telefonisch.',
    highlights: [h('Sprechzeiten', 'Aktuell und übersichtlich.'), h('Termin vereinbaren', 'Telefonisch während der Sprechzeiten.'), h('Anfahrt', 'Adresse, Route und Parkmöglichkeiten.')] },
  shop: { tagline: 'Vor Ort einkaufen, persönlich beraten', intro: 'Was wir führen, wann wir öffnen und wie Sie uns erreichen. Fragen beantworten wir gern am Telefon.',
    highlights: [h('Sortiment', 'Ein Überblick über das, was im Laden steht.'), h('Beratung', 'Rufen Sie an oder kommen Sie vorbei.'), h('Abholen', 'Zurücklegen lassen und abholen, wann es passt.')] },
  trades: { tagline: 'Saubere Arbeit zum vereinbarten Termin', intro: 'Sie schildern Ihr Anliegen, wir melden uns mit einem Angebot. Der Preis steht fest, bevor wir anfangen.',
    highlights: [h('Angebot vorab', 'Sie wissen, was es kostet, bevor es losgeht.'), h('Pünktlich', 'Wir kommen zum vereinbarten Termin.'), h('In Ihrer Nähe', 'Unterwegs im Ort und in der Umgebung.')] },
};
const s3 = (a: [string, string], b: [string, string], c: [string, string]): Step[] => [a, b, c].map(([title, text]) => ({ title, text }));
const STEPS_DE: Partial<Record<Category, Step[]>> = {
  salon: s3(['Anrufen', 'Sagen Sie, was Sie wünschen.'], ['Termin wählen', 'Wir finden den passenden Tag.'], ['Vorbeikommen', 'Zum Termin da sein, den Rest machen wir.']),
  clinic: s3(['Melden', 'Telefonisch während der Sprechzeiten.'], ['Termin vereinbaren', 'Tag und Uhrzeit festlegen.'], ['Kommen', 'Wir nehmen uns Zeit.']),
  workshop: s3(['Problem schildern', 'Am Telefon oder vor Ort.'], ['Kostenvoranschlag', 'Sie stimmen zu, bevor gearbeitet wird.'], ['Auto abholen', 'Zum vereinbarten Termin.']),
  trades: s3(['Anliegen schildern', 'Am Telefon oder per Formular.'], ['Angebot erhalten', 'Der Preis steht vorher fest.'], ['Arbeit erledigt', 'Am vereinbarten Tag.']),
  shop: s3(['Aussuchen', 'Im Laden oder am Telefon nachfragen.'], ['Zurücklegen', 'Wir legen es für Sie beiseite.'], ['Abholen', 'Wann es Ihnen passt.']),
};

export function defaultCopy(category: Category, lang: Lang): Copy {
  if (lang === 'pt-BR') return PT[category] ?? PT.restaurant;
  if (lang === 'de') return DE[category] ?? DE.restaurant;
  return EN_RESTAURANT; // EN copy per category: extend when that market starts
}

/** "How it works" – describes the contact process only, no facts about the business. */
const STEPS_PT: Partial<Record<Category, Step[]>> = {
  salon: [
    { title: 'Chame no WhatsApp', text: 'Diga o serviço que você quer.' },
    { title: 'Escolha o horário', text: 'Combinamos o melhor dia para você.' },
    { title: 'É só vir', text: 'Chegue no horário e aproveite.' },
  ],
  clinic: [
    { title: 'Entre em contato', text: 'Pelo WhatsApp ou telefone.' },
    { title: 'Agende a consulta', text: 'Escolha dia e horário.' },
    { title: 'Seja atendido', text: 'Com tempo e atenção.' },
  ],
  workshop: [
    { title: 'Descreva o problema', text: 'Mande uma mensagem ou fotos pelo WhatsApp.' },
    { title: 'Receba o orçamento', text: 'Você aprova antes de qualquer serviço.' },
    { title: 'Retire o carro', text: 'No prazo combinado.' },
  ],
  trades: [
    { title: 'Envie fotos', text: 'Mostre o serviço pelo WhatsApp.' },
    { title: 'Receba o orçamento', text: 'Valor combinado antes de começar.' },
    { title: 'Serviço feito', text: 'No dia e horário marcados.' },
  ],
  shop: [
    { title: 'Escolha', text: 'Veja os produtos ou pergunte pelo WhatsApp.' },
    { title: 'Reserve', text: 'Separamos para você.' },
    { title: 'Retire ou receba', text: 'Como for melhor para você.' },
  ],
};

export function defaultSteps(category: Category, lang: Lang): Step[] | undefined {
  return lang === 'pt-BR' ? STEPS_PT[category] : lang === 'de' ? STEPS_DE[category] : undefined;
}
