// Default, neutral copy per category – used when the research step has nothing better.
// All of it is our own text (rule 4).
import type { Category, Lang } from './brief.ts';

type Copy = { tagline: string; intro: string; highlights: { title: string; text: string }[] };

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
      { title: 'Produtos de qualidade', text: 'Marcas profissionais em todos os serviços.' },
    ],
  },
  workshop: {
    tagline: 'Seu carro em boas mãos',
    intro: 'Diagnóstico honesto, orçamento claro e serviço bem feito. Peça seu orçamento pelo WhatsApp.',
    highlights: [
      { title: 'Orçamento transparente', text: 'Você sabe o que será feito antes de começar.' },
      { title: 'Equipe técnica', text: 'Experiência com as principais marcas.' },
      { title: 'Agilidade', text: 'Prazo combinado é prazo cumprido.' },
    ],
  },
  clinic: {
    tagline: 'Atendimento cuidadoso, perto de você',
    intro: 'Profissionais qualificados e um ambiente acolhedor. Veja as especialidades e agende sua consulta.',
    highlights: [
      { title: 'Agendamento simples', text: 'Marque pelo WhatsApp ou telefone.' },
      { title: 'Equipe qualificada', text: 'Atendimento humano e atencioso.' },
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
    intro: 'Atendimento rápido, preço justo e trabalho garantido. Peça seu orçamento sem compromisso.',
    highlights: [
      { title: 'Orçamento grátis', text: 'Envie fotos pelo WhatsApp e receba um valor.' },
      { title: 'Pontualidade', text: 'Chegamos no horário combinado.' },
      { title: 'Garantia', text: 'Serviço com garantia por escrito.' },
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
