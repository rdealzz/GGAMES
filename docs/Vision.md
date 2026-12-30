# Visão

**Última Rodada** é um FPS tático de navegador: abre por um link, sem instalar nada, e precisa parecer um jogo de caixa.

## Pilares
Em caso de conflito, o de cima vence.

1. **Resposta.** O comando aparece na tela no quadro seguinte. Nenhum efeito atrasa ou desvia a mira.
2. **Fluidez.** FPS estável vale mais que efeito bonito. A qualidade desce sozinha antes de o jogo engasgar.
3. **Peso.** Corpo, arma e queda têm massa. Realismo até onde não atrapalha o jogo.
4. **Acabamento.** O detalhe pequeno (cápsula no chão, dedo no gatilho) é o que separa protótipo de jogo.

## Identidade
Não é cópia de outro FPS. O que é nosso:
- cenário e nomes brasileiros: Porto, Vila, Estação, Quarentena; times Maré e Brasa; as bebidas do modo zumbis;
- luz quente de fim de tarde, casario, contêiner e ferrugem (ver [ArtStyle](ArtStyle.md));
- o objetivo é invadir ou desligar um terminal, não plantar bomba;
- armas e cenário são modelados em código, em `tools/` e `src/`; as pessoas partem dos dados livres (CC0) do MakeHuman. Nada comprado.

## O que o jogo não é
- Não tem corrida (sprint). Corre-se por padrão e anda-se devagar para não fazer barulho; correr mais rápido que isso apagaria a escolha.
- Não é simulador: a bala é instantânea.

## Lista final do guia mestre
| Item | Situação |
| --- | --- |
| Movimento natural | feito, falta a avaliação de quem joga |
| Performance estável | base feita; falta medir em placas de vídeo reais |
| Código organizado | feito |
| Armas com peso | parcial |
| Mãos realistas | parcial |
| Interface premium | parcial |
| IA convincente | pendente |
| Áudio profissional | pendente |

A ordem do que vem está em [Roadmap](Roadmap.md).
