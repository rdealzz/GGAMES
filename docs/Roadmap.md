# Roteiro

Um módulo por vez. Cada um termina com testes, medição e uma parada para jogar, porque sensação não se mede em teste.

| # | Módulo | Situação |
| --- | --- | --- |
| 0 | Estrutura de pastas, documentos e testes | feito |
| 1 | Passo fixo, interpolação, grade, menos lixo, medidor | feito |
| 2 | Movimento e câmera | feito, aguarda avaliação de quem joga |
| 3 | **Mãos e armas** (alta prioridade no guia) | próximo |
| 4 | Bots: audição, cobertura, flanco, granada | |
| 5 | Personagens: reação a tiro, ragdoll, camadas | |
| 6 | Áudio 3D, oclusão, reverberação, pisos | |
| 7 | Mapas: altura, rampa, ambiente vivo, objetos físicos | |
| 8 | Luz e efeitos | |
| 9 | Interface | |
| 10 | Rede | depende de decidir sobre servidor |

## Módulo 3 em passos
1. Assinatura de coice por arma: subida, recuo, giro e tempo de volta próprios.
2. Mão que reage: punho e dedos cedem ao coice; ombro acompanha.
3. Troca de arma com peso e recarga em etapas, que guarda onde parou.
4. Penetração por material e ricochete raso.
5. Detalhe de pele e luva de perto.

## Riscos
| Risco | Resposta |
| --- | --- |
| Quebrar o que já funciona | testes de regra, partidas simuladas e teste no navegador a cada módulo |
| Sensação pior apesar do número melhor | parada para jogar; os números ficam em tabelas fáceis de mudar |
| Efeito novo derrubar o FPS | todo efeito tem degrau em que desliga; F3 antes e depois |
| Cadência corrigida mexer no equilíbrio | ajustar `rpm` em `weapons.js` se as automáticas parecerem fortes |
| Partes do código compartilhadas com Maré Alta | abrir a corrida depois de cada módulo |

## Como testar
```bash
npm test
```
Regras, física, movimento e partidas inteiras, em cerca de 2 segundos. O teste no navegador é `tests/e2e/fumaca.mjs`; o começo do arquivo explica o uso.
