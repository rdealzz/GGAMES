# Personagens e mãos

Código: `src/animation/`. Malhas de pessoas e mãos saem de `tools/gente.mjs` e `tools/mao.mjs`, a partir dos dados livres (CC0) do MakeHuman.

## O que existe
- Esqueleto de 17 juntas mais rosto e dedos, com IK de braços e pernas (`esqueleto.js`).
- Pessoas com pele, roupa com caimento e coletes; três operadores por time; versão leve para longe.
- Mãos em primeira pessoa com dedos independentes, dedo no gatilho, luvas e gestos emendados (`maos.js`, `gestos.js`, `pegadas.js`).
- Mão que reage ao tiro: a arma empina mais que o punho, os dedos apertam, a mão da frente fica um pouco para trás e o ombro cede numa rajada (`visao.js`).
- Troca com peso: a arma de agora desce, a outra sobe no tempo dela.
- Pose por procedimento: passada, tronco que segue a mira, recarga, queda.

## O que falta
| Item | Módulo |
| --- | --- |
| Antebraço e luva com mais detalhe de perto | 5 |
| Reação a tiro conforme a parte e o lado atingidos | 5 |
| Ragdoll leve (a queda hoje é pose fixa, em dois sentidos) | 5 |
| Camadas de animação separadas para pernas, tronco e braços | 5 |

## Regra de desempenho
Pose usa `tv`, `tq` e `te`, rascunhos que valem até o fim da pose. Quem precisa guardar o valor copia ou usa `v3`.
