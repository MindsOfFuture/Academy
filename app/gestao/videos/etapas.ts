/** As 10 etapas do Empreenda+, com os mesmos nomes da trilha (public/lg2/jornada/js/jornada.js). */
export const ETAPAS = [
  { n: 1, nome: "Você e a sua ideia de negócio" },
  { n: 2, nome: "Quem são seus clientes e como compram" },
  { n: 3, nome: "Mercado, concorrentes e oportunidades" },
  { n: 4, nome: "Produto, por que comprar de você e teste da ideia" },
  { n: 5, nome: "Custos, preço e quanto sobra" },
  { n: 6, nome: "Dinheiro para começar e para os primeiros meses" },
  { n: 7, nome: "Como você produz, compra e entrega" },
  { n: 8, nome: "Abrir o seu negócio: CNPJ, MEI e impostos" },
  { n: 9, nome: "Licenças e endereço" },
  { n: 10, nome: "Vendas, pessoas e plano de ação" },
] as const;

/** Vídeo de abertura ("Ver como funciona"): capa e topo da trilha, antes de qualquer etapa. No banco, modulo = 0. */
export const ABERTURA = { n: 0, nome: "Como funciona o app (capa e topo da trilha)" } as const;

/** Nome do lugar, igual ao do histórico no banco (lg2_video_lugar). */
export const lugarEmpreenda = (n: number) => (n === 0 ? "Empreenda+ › Abertura" : `Empreenda+ › Etapa ${n}`);
