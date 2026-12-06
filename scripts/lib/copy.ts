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

export function defaultCopy(category: Category, lang: Lang): Copy {
  if (lang === 'pt-BR') return PT[category] ?? PT.restaurant;
  return EN_RESTAURANT; // EN/DE copy per category: extend when those markets start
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
  return lang === 'pt-BR' ? STEPS_PT[category] : undefined;
}
