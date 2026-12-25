// Os créditos e licenças, num lugar só: a tela da página e a tela em Kotlin (KT16) mostram este texto.
export type CreditText = string | { text: string; href: string };
export interface CreditSection { title: string; paragraphs: CreditText[][] }

export const CREDITS: readonly CreditSection[] = [
  {
    title: 'Ilustrações dos exercícios',
    paragraphs: [
      [
        'Everkinetic, criado por Greg Priday (', { text: 'github.com/everkinetic/data', href: 'https://github.com/everkinetic/data' },
        '), sob a licença Creative Commons Atribuição-CompartilhaIgual 4.0 (', { text: 'CC BY-SA 4.0', href: 'https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br' }, ').'
      ],
      ['Modificações: fundo removido, traço na cor do tema, coordenadas arredondadas e alguns desenhos vetorizados a partir das imagens PNG do projeto. As ilustrações modificadas seguem sob a mesma licença.']
    ]
  },
  {
    title: 'Personagem do modo RPG',
    paragraphs: [
      [
        'Retratos em camadas do OpenWorld (', { text: 'github.com/SihanXU/openworld', href: 'https://github.com/SihanXU/openworld' },
        '), dedicados ao domínio público pelos autores (', { text: 'CC0 1.0', href: 'https://creativecommons.org/publicdomain/zero/1.0/deed.pt-br' }, '). Reduzidos à metade e escolhidos só os corpos adultos.'
      ],
      ['A montagem do retrato e a tabela de cores foram adaptadas do código do OpenWorld (licença MIT, Copyright (c) 2026 The OpenWorld authors). Emblemas, classes e animações são do próprio app.']
    ]
  },
  {
    title: 'Programas de código aberto',
    paragraphs: [['React e React DOM (Meta, licença MIT), Zustand (Poimandres, MIT), Capacitor (Ionic, MIT), Workbox (Google, MIT), Tailwind CSS (Tailwind Labs, MIT) e Kotlin, Jetpack Compose e AndroidX (JetBrains e Google, Apache 2.0).']]
  }
];
