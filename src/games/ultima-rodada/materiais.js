// Do que as coisas são feitas. Uma tabela só diz como cada material segura a bala, como ele se quebra e que barulho faz.
//  Bala:   casca = força perdida só para furar a pele · metro = força perdida por metro atravessado · rico = chance de ricochete num tiro bem de raspão
//  Marca:  furo = desenho (ver efeitos.js) · tam = tamanho em metros · metal = o furo reflete
//  Quebra: lascas por tiro, grao = tamanho delas, fino = quanto são compridas · faisca = de 0 a 1 · po = quanta poeira levanta · cor = a de dentro
//  Som:    qual receita de som.js toca na batida
export const FURO = { cratera: 0, metal: 1, madeira: 2, pano: 3, queimado: 4, sangue: 5, risco: 6, vidro: 7 };
export const MATERIAL = {
  reboco:   { casca: 0.34, metro: 0.95, rico: 0.10, furo: 0, tam: 0.15, lascas: 6, grao: 0.016, fino: 1,   faisca: 0,    po: 1.15, cor: '#a59a8a', som: 'reboco' },
  concreto: { casca: 0.35, metro: 0.80, rico: 0.45, furo: 0, tam: 0.13, lascas: 6, grao: 0.014, fino: 1,   faisca: 0.3,  po: 1,    cor: '#8f8a82', som: 'concreto' },
  tijolo:   { casca: 0.34, metro: 0.90, rico: 0.22, furo: 0, tam: 0.14, lascas: 7, grao: 0.017, fino: 1.2, faisca: 0.1,  po: 1.1,  cor: '#a8593f', som: 'reboco' },
  pedra:    { casca: 0.38, metro: 0.90, rico: 0.50, furo: 0, tam: 0.12, lascas: 5, grao: 0.012, fino: 1,   faisca: 0.4,  po: 0.8,  cor: '#8b857a', som: 'concreto' },
  asfalto:  { casca: 0.40, metro: 1.00, rico: 0.35, furo: 0, tam: 0.12, lascas: 5, grao: 0.011, fino: 1,   faisca: 0.2,  po: 0.8,  cor: '#4c4a48', som: 'concreto' },
  metal:    { casca: 0.30, metro: 0.22, rico: 0.85, furo: 1, tam: 0.11, lascas: 0, grao: 0.010, fino: 1,   faisca: 1,    po: 0.22, cor: '#c9ccd0', som: 'metal', metal: 1 }, // contêiner, vagão e máquina são ocos: o que segura é a chapa
  madeira:  { casca: 0.16, metro: 0.20, rico: 0.04, furo: 2, tam: 0.15, lascas: 9, grao: 0.019, fino: 3.6, faisca: 0,    po: 0.5,  cor: '#c79a63', som: 'madeira' },
  vidro:    { casca: 0.06, metro: 0.90, rico: 0.12, furo: 7, tam: 0.24, lascas: 9, grao: 0.012, fino: 1.8, faisca: 0,    po: 0.18, cor: '#b9d2d4', som: 'vidro' },
  pano:     { casca: 0.04, metro: 0.25, rico: 0,    furo: 3, tam: 0.09, lascas: 0, grao: 0.010, fino: 1,   faisca: 0,    po: 0.4,  cor: '#5a554e', som: 'pano' },
  papelao:  { casca: 0.03, metro: 0.10, rico: 0,    furo: 3, tam: 0.09, lascas: 3, grao: 0.014, fino: 1.4, faisca: 0,    po: 0.3,  cor: '#a98356', som: 'pano' },
  borracha: { casca: 0.12, metro: 0.60, rico: 0.02, furo: 3, tam: 0.08, lascas: 2, grao: 0.010, fino: 1,   faisca: 0,    po: 0.2,  cor: '#2a2a2b', som: 'pano' },
};
/** Nome da textura ou da peça → material que a bala encontra */
export const DA_TEXTURA = { chapa: 'metal', cantaria: 'pedra', tijoloLiso: 'tijolo' };
export const material = (nome) => MATERIAL[nome] || MATERIAL[DA_TEXTURA[nome]] || MATERIAL.reboco;
