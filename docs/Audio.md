# Áudio

Código: `src/audio/audio.js`. Todo som é gerado na hora (ruído filtrado e tons), sem arquivo de áudio.

## O que existe
Tiro, passo, impacto, recarga, interface e vozes dos zumbis; volume por distância e lado esquerdo ou direito.

## O que falta (módulo 6)
| Item | Como |
| --- | --- |
| Som em 3D | `PannerNode` com HRTF, com limite de vozes |
| Oclusão | um raio até a fonte; parede fecha um filtro grave |
| Reverberação e eco | duas respostas geradas, aberto e fechado, misturadas conforme o espaço em volta |
| Tiro longe diferente de perto | camadas: estalo, corpo, cauda |
| Passo por piso | o material já existe no mundo sólido |
| Ambiente por mapa | porto, rua, estação, enfermaria |

**Risco:** HRTF custa processador. O orçamento é 1 ms por quadro com 16 vozes; acima disso, as distantes voltam ao estéreo.

**Decisão em aberto:** som gerado tem teto de realismo. Para disparo de nível profissional, o caminho é gravação com licença livre. É escolha do dono do projeto, porque aumenta o arquivo.
