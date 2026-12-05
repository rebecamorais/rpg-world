Stream: Síntese · Date: 2026-12-05 · Model: claude-opus-5-5

# Regras do SRD, rolagens e crescimento (pesquisa da noite de 05/12)

Pedido da Rebeca: mapear o que do SRD 5.1 (2014) e do SRD 5.2.1 (2024) ainda podemos usar; planejar UI/UX para os vários usos do app, com log de rolagens e rolagem rápida de salvaguarda e perícia com a soma fácil de entender; e formas de atrair mais pessoas.

Nada aqui foi decidido por ela. Tudo é proposta para revisar.

## Arquivos

| Arquivo                                                    | Frente                                                   | Modelo                      |
| ---------------------------------------------------------- | -------------------------------------------------------- | --------------------------- |
| [01-srd-lacunas.md](01-srd-lacunas.md)                     | O que falta do SRD em `content/` e o que a ficha não usa | sonnet                      |
| [02-ux-estado-atual.md](02-ux-estado-atual.md)             | Como o app rola e mostra salvaguardas e perícias hoje    | sonnet                      |
| [03-ux-padroes-de-rolagem.md](03-ux-padroes-de-rolagem.md) | Como outras ferramentas fazem rolagem, soma e log        | claude-opus-5-5 (inherited) |
| [04-crescimento.md](04-crescimento.md)                     | Como atrair jogadores, mestres e contribuidores          | claude-opus-5-5 (inherited) |
| [05-revisao-critica.md](05-revisao-critica.md)             | Revisão adversária das recomendações                     | claude-opus-5-5 (inherited) |
| este                                                       | Síntese e recomendação                                   | claude-opus-5-5             |

## O que a pesquisa achou (resumo)

- **Não existe rolador de dados no app.** Não dá para rolar salvaguarda, perícia, atributo, ataque, dano nem iniciativa; a ficha mostra só o total (`+N`). Conferido de novo pela revisão: nada fora dos testes.
- **A soma de hoje é só atributo + proficiência.** `getHalfProficiencyBonus` (`shared/systems/dnd5e/calculations.ts:19`) existe e ninguém chama: o Pau para Toda Obra do Bardo, o Talento Confiável e a Exaustão de 2024 não entram na soma.
- **Tocar o nome da linha liga a proficiência**, e o cartão de atributo inteiro abre a edição. Rolar "tocando o valor" esbarraria nos dois (revisão, A1).
- **Do SRD, muita coisa já está em arquivo e a ficha não usa:** espécies, antecedentes, talentos, características opcionais, idiomas, maestria, glossário, ações, estados, Exaustão, raridade e sintonização. Fora de `content/` faltam itens mágicos (partes 3 e 4, #280), criaturas (#287), armadilhas, perigos e doenças.
- **Português de 2024 está vazio:** as 339 magias e os 349 itens do 5.2 têm nome em pt e nenhuma descrição, e as 12 classes e 15 condições também só têm nome; os arquivos pt de espécies, antecedentes, talentos, glossário, ações, estados, idiomas e maestria de 2024 existem e estão vazios (contado arquivo a arquivo em 05/12). As 319 magias de 2014 têm descrição em pt.
- **Crescimento:** ferramentas parecidas cresceram tirando atrito e pela mesa inteira (o convite da mesa), não por marketing. O português é uma brecha real (a Wizards parou de traduzir D&D em 2024), mas só para 2014 enquanto o 2024 não tiver texto em pt.

## Recomendação

### 1. Rolagens: começar pequeno, só na ficha, sem banco

> **Substituído em 05/12.** A implementação abaixo (fase 1 só no navegador, vantagem depois de rolar, histórico de 10 na memória, "copiar" no lugar do Discord) foi abandonada. O que vale é o [desenho de rolagens](../../superpowers/specs/2026-12-05-rolagens-design.md) (servidor rola, aba Batalha, mestre, Discord), acompanhado no épico #362. Esta seção fica pelo histórico da pesquisa.

Plano (substituído): [2026-12-05-rolagens-na-ficha.md](../../plans/2026-12-05-rolagens-na-ficha.md). Em resumo:

1. **Fase 1 (só no navegador):** um botão de dado (alvo de 44 px) à direita de cada linha de salvaguarda e perícia e em cada atributo, separado do nome e do valor. O resultado mostra o total grande e, ao tocar, a soma com nome em cada parte (d20, atributo, proficiência). Vantagem e desvantagem depois da rolagem (rola o segundo d20 e mostra os dois). O resultado é lido por leitores de tela (`aria-live`) e respeita "reduzir movimento". As últimas ~10 rolagens ficam na memória da página, sem salvar em lugar nenhum.
2. **Antes da fase 1, ou junto:** a soma passa a usar o que a ficha já sabe e ainda não aplica (meia proficiência do Bardo), para a explicação não mostrar uma conta incompleta.
3. **Fase 2 (log da mesa), só se uma mesa real pedir:** o servidor rola (senão qualquer um forja um 20 no log), tabela própria com limite de linhas, visível para todos ou só para o mestre, e o canal da mesa continua mandando aviso vazio, com a leitura pela API que já filtra o que cada um pode ver.
4. **No lugar do webhook do Discord:** um botão "copiar rolagem" com o texto pronto ("Ana: Furtividade 17 (d20 12 + Des 3 + prof 2)"). Sem segredo guardado, sem backend.

Por que não a versão maior: o log no aparelho dividido por sessão não tem "sessão" para dividir e seria trocado pela fase 2 (revisão, A3); o broadcast com o resultado no canal da mesa vazaria as rolagens escondidas do mestre (A4); o webhook pede guardar um segredo por mesa para um ganho que o "copiar" quase cobre (A6).

**Tensão com a decisão de 30/11** ("ficha por último"): ela fala de conteúdo do SRD, não de rolagem, mas as partes da soma que faltam (Talento Confiável, Exaustão, Inspiração) vêm com as mudanças de ficha adiadas. Por isso a fase 1 mostra só o que a ficha já calcula, e cada parte nova entra na soma quando a ficha a ganhar. **Decisão da Rebeca:** fazer a fase 1 agora ou depois do conteúdo.

### 2. SRD: manter a ordem dela, e acrescentar o português de 2024

1. Conteúdo em arquivo, como está: itens mágicos parte 3 (plano no #359) e 4, criaturas (#287), e armadilhas, perigos e doenças (hoje só uma nota na #286; pedem issue própria).
2. **Novo: descrições em pt de 2024.** Sem elas o app em português de 2024 mostra só nomes. Antes de importar, conferir a licença de cada fonte: a fonte `decito` não declara licença, e o texto pt de 2014 vem do Foundry VTT Brasil sob OGL 1.0a (revisão, A7 e A8); o que a OGL permite aqui é pergunta de conformidade em aberto, não conclusão. Pede issue e plano próprios; o caminho mais seguro é tradução própria via Weblate.
3. Depois, a ficha usa o que está em arquivo: criação de 2024 com espécie, antecedente e talento de origem; contagens de magia de 2024 (`CLASS_AUTOMATION.spellProgression` ainda só 2014); Inspiração (#283); Exaustão; raridade e sintonização na Mochila.

Sem issue hoje: regras de 2014 como texto (descanso, visão e luz, cobertura, viagem), multiclasse, armadilhas, perigos, doenças e as descrições pt de 2024.

### 3. Crescimento: o barato primeiro, com o que já está pronto

Em ordem:

1. **GitHub:** topics (`dnd`, `5e`, `srd`, `character-sheet`, `ttrpg`), mais `good first issue` (as descrições pt de 2024 rendem várias), PRs nas listas awesome de 5e e RPG. Umas 3 horas.
2. **Uma postagem por canal, uma vez,** com um GIF do Grimório: servidores brasileiros de RPG no Discord, grupos do Facebook, o tópico de ferramentas do r/DnD ou r/dndnext. Mostrar o 2014 em português, que está completo. Umas 4 a 6 horas.
3. **AlternativeTo e itch.io** (listagem simples).
4. **Página pública em pt** ("ficha de D&D 5e online em português"), dizendo o que existe hoje (2014 completo em pt, 2024 em inglês com nomes em pt) e sem marca da Wizards fora do uso descritivo. Antes de publicar, conferir a OGL do texto pt no texto oficial (pergunta em aberto, não conclusão).
5. **Depois:** imagem ou link público da ficha para compartilhar, e o "copiar rolagem".

**Fica de fora por agora:** indexar o `/demo` (o layout diz que não é conteúdo para ranquear, e a spec registra direitos de imagem das mulheres retratadas sem revisão jurídica: revisão, A9), anúncio pago, vídeo próprio e modo visitante completo.

## O que a revisão crítica mudou

| Ataque                                                 | Antes                           | Agora                                                |
| ------------------------------------------------------ | ------------------------------- | ---------------------------------------------------- |
| A1: tocar o valor rola                                 | tocar o número                  | botão próprio de 44 px                               |
| A3: log no aparelho por sessão                         | `localStorage` dividido por dia | últimas ~10 na memória                               |
| A4: broadcast vaza rolagem escondida; cliente forja 20 | broadcast com o resultado       | servidor rola; canal só avisa                        |
| A6: webhook do Discord                                 | webhook por mesa                | botão "copiar rolagem"                               |
| A7: SEO "2024 em português"                            | página para 2024 em pt          | 2014 em pt primeiro; issue para o 2024 em pt         |
| A8: OGL no texto pt                                    | uso nominativo basta            | pergunta em aberto: conferir a OGL antes de publicar |
| A9: indexar `/demo`                                    | primeira ação                   | fora, por direitos de imagem                         |
| A10: rolagem não traz gente nova                       | rolagem primeiro                | crescimento barato e rolagem fase 1 em paralelo      |

## Confiança

- **Alta:** não há rolador; a soma é só atributo + proficiência; magias de 2024 sem descrição em pt (conferido: 339 nomes, 0 descrições; 2014: 319 de 319).
- **Média:** padrões de rolagem (fontes oficiais e fóruns, sem acesso direto ao Reddit); lacunas de uso do SRD (medidas por grep, não rodando o app); efeito das ações de crescimento.
- **Baixa:** tamanho em horas das ações; leitura da OGL (de memória, não é parecer jurídico); limites do plano Free do Supabase.

## Perguntas para a Rebeca

1. ~~Rolagem fase 1 agora, ou depois do conteúdo do SRD?~~ **Respondida em 05/12: depois do conteúdo do SRD.**
2. Na mesa, rolagem escondida do mestre deve aparecer como "o mestre rolou" para os jogadores?
3. Público primeiro: quem joga em português, ou mestres online em geral?
4. Abrir issue para as descrições pt de 2024 e para armadilhas, perigos e doenças?
5. Quer uma contagem de visitas sem cookies para comparar os canais?
