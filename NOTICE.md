<!-- Gerado por `npm run content:notice` a partir de NOTICE.template.md e de content/dnd5e/. Não edite à mão. -->

# Conteúdo de terceiros e créditos

O código do RPG World é licenciado sob a GNU GPLv3 (ver [LICENSE](LICENSE)). O conteúdo de regras
(`content/`) vem das fontes abaixo, cada uma com a sua licença.

Os retratos da demo dos Pioneers em `public/demo/pioneers` foram gerados com IA (ChatGPT / OpenAI Image Generation).

## System Reference Document 5.1

Atribuição oficial em inglês:

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at <https://dnd.wizards.com/resources/systems-reference-document>. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

Atribuição oficial em espanhol:

Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 ("SRD 5.1") de Wizards of the Coast LLC, que está disponible en [https://dnd.wizards.com/es/resources/systems-reference-document](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1_ES.pdf). El SRD 5.1 tiene la licencia Creative Commons Atribución/Reconocimiento 4.0 Licencia Pública Internacional, que está disponible en <https://creativecommons.org/licenses/by/4.0/legalcode.es>.

Só a forma foi adaptada: os textos em inglês receberam as tags do RPG World (`{@…}`, como `{@condition …}`) e foram organizados em campos, listas e tabelas em Markdown. Esta nota indica as mudanças, como pede a CC BY 4.0 (§3(a)(1)(B)).

Arquivos: `content/dnd5e/srd-5.1/` (magias, itens, condições, classes, espécies, antecedentes, talentos, características opcionais, idiomas, ações, estados, doenças, armadilhas, criaturas, sentidos e regras; edição de 2014). O app mostra os textos em inglês e português. Os arquivos `i18n/es`, `i18n/sv` e `i18n/tr` estão no repositório e são creditados abaixo, mas o app não os mostra.

## System Reference Document 5.2.1

Atribuição oficial em inglês:

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at <https://www.dndbeyond.com/srd>. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

Só a forma foi adaptada: os textos em inglês receberam as tags do RPG World (`{@…}`, como `{@condition …}`) e foram organizados em campos, listas e tabelas em Markdown. Esta nota indica as mudanças, como pede a CC BY 4.0 (§3(a)(1)(B)).

Arquivos: `content/dnd5e/srd-5.2/` (magias, itens, condições, classes, espécies, antecedentes, talentos, características opcionais, idiomas, maestrias de armas, regras, ações, estados, doenças, armadilhas, perigos, criaturas e sentidos; edição de 2024). O app mostra os textos em inglês e português. Os arquivos `i18n/es`, `i18n/sv` e `i18n/tr` estão no repositório e são creditados abaixo, mas o app não os mostra.

## Fornecedores do conteúdo

Quem forneceu os dados e as traduções das fontes acima, e em quais arquivos do repositório.

### 5e SRD API

Os dados das magias em inglês do SRD 5.1 (identificadores como `acid-arrow`, nível, escola, componentes e os textos) foram obtidos primeiro da 5e SRD API (<https://www.dnd5eapi.co>), cujos dados vêm do repositório <https://github.com/5e-bits/5e-database>, distribuído sob a licença MIT; o 5etools só completou o que faltava.

Endereço: <https://www.dnd5eapi.co>.

Licença: MIT.

```text
MIT License

Copyright (c) [2018-2020] [Adrian Padua, Christopher Ward]

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Usado em:

- SRD 5.1, dados e textos em inglês (magias): `content/dnd5e/srd-5.1/spells.json`, `content/dnd5e/srd-5.1/i18n/en/spells.json`.

### 5etools

Dados e textos em inglês do SRD extraídos do 5etools (<https://github.com/5etools-mirror-3/5etools-src>, versão fixada em `scripts/content/5etools-source.ts`), só das entradas que ele marca como SRD, nas duas edições. As seções de regras que o 5etools só tem no texto dos livros (as regras gerais do SRD 5.1 e a Multiclasse das duas edições) saem desse texto, só as que o PDF do SRD imprime, com a redação corrigida pelo PDF. Os textos são do SRD e seguem a licença dele (CC BY 4.0, atribuições acima).

Endereço: <https://github.com/5etools-mirror-3/5etools-src>.

Usado em:

- SRD 5.1, dados e textos em inglês (magias, itens, condições, classes, espécies, antecedentes, talentos, características opcionais, idiomas, ações, estados, doenças, armadilhas, criaturas, sentidos e regras): `content/dnd5e/srd-5.1/spells.json`, `content/dnd5e/srd-5.1/i18n/en/spells.json`, `content/dnd5e/srd-5.1/items.json`, `content/dnd5e/srd-5.1/i18n/en/items.json`, `content/dnd5e/srd-5.1/conditions.json`, `content/dnd5e/srd-5.1/i18n/en/conditions.json`, `content/dnd5e/srd-5.1/classes.json`, `content/dnd5e/srd-5.1/i18n/en/classes.json`, `content/dnd5e/srd-5.1/species.json`, `content/dnd5e/srd-5.1/i18n/en/species.json`, `content/dnd5e/srd-5.1/backgrounds.json`, `content/dnd5e/srd-5.1/i18n/en/backgrounds.json`, `content/dnd5e/srd-5.1/feats.json`, `content/dnd5e/srd-5.1/i18n/en/feats.json`, `content/dnd5e/srd-5.1/optional-features.json`, `content/dnd5e/srd-5.1/i18n/en/optional-features.json`, `content/dnd5e/srd-5.1/languages.json`, `content/dnd5e/srd-5.1/i18n/en/languages.json`, `content/dnd5e/srd-5.1/actions.json`, `content/dnd5e/srd-5.1/i18n/en/actions.json`, `content/dnd5e/srd-5.1/statuses.json`, `content/dnd5e/srd-5.1/i18n/en/statuses.json`, `content/dnd5e/srd-5.1/diseases.json`, `content/dnd5e/srd-5.1/i18n/en/diseases.json`, `content/dnd5e/srd-5.1/traps.json`, `content/dnd5e/srd-5.1/i18n/en/traps.json`, `content/dnd5e/srd-5.1/creatures.json`, `content/dnd5e/srd-5.1/i18n/en/creatures.json`, `content/dnd5e/srd-5.1/senses.json`, `content/dnd5e/srd-5.1/i18n/en/senses.json`, `content/dnd5e/srd-5.1/rules.json`, `content/dnd5e/srd-5.1/i18n/en/rules.json`.
- SRD 5.2.1, dados e textos em inglês (magias, itens, condições, classes, espécies, antecedentes, talentos, características opcionais, idiomas, maestrias de armas, regras, ações, estados, doenças, armadilhas, perigos, criaturas e sentidos): `content/dnd5e/srd-5.2/spells.json`, `content/dnd5e/srd-5.2/i18n/en/spells.json`, `content/dnd5e/srd-5.2/items.json`, `content/dnd5e/srd-5.2/i18n/en/items.json`, `content/dnd5e/srd-5.2/conditions.json`, `content/dnd5e/srd-5.2/i18n/en/conditions.json`, `content/dnd5e/srd-5.2/classes.json`, `content/dnd5e/srd-5.2/i18n/en/classes.json`, `content/dnd5e/srd-5.2/species.json`, `content/dnd5e/srd-5.2/i18n/en/species.json`, `content/dnd5e/srd-5.2/backgrounds.json`, `content/dnd5e/srd-5.2/i18n/en/backgrounds.json`, `content/dnd5e/srd-5.2/feats.json`, `content/dnd5e/srd-5.2/i18n/en/feats.json`, `content/dnd5e/srd-5.2/optional-features.json`, `content/dnd5e/srd-5.2/i18n/en/optional-features.json`, `content/dnd5e/srd-5.2/languages.json`, `content/dnd5e/srd-5.2/i18n/en/languages.json`, `content/dnd5e/srd-5.2/weapon-masteries.json`, `content/dnd5e/srd-5.2/i18n/en/weapon-masteries.json`, `content/dnd5e/srd-5.2/rules.json`, `content/dnd5e/srd-5.2/i18n/en/rules.json`, `content/dnd5e/srd-5.2/actions.json`, `content/dnd5e/srd-5.2/i18n/en/actions.json`, `content/dnd5e/srd-5.2/statuses.json`, `content/dnd5e/srd-5.2/i18n/en/statuses.json`, `content/dnd5e/srd-5.2/diseases.json`, `content/dnd5e/srd-5.2/i18n/en/diseases.json`, `content/dnd5e/srd-5.2/traps.json`, `content/dnd5e/srd-5.2/i18n/en/traps.json`, `content/dnd5e/srd-5.2/hazards.json`, `content/dnd5e/srd-5.2/i18n/en/hazards.json`, `content/dnd5e/srd-5.2/creatures.json`, `content/dnd5e/srd-5.2/i18n/en/creatures.json`, `content/dnd5e/srd-5.2/senses.json`, `content/dnd5e/srd-5.2/i18n/en/senses.json`.

### Documento de referencia del sistema 5.1

Edição oficial em espanhol do SRD 5.1 (atribuição em espanhol acima), extraída do PDF oficial (<https://www.dndbeyond.com/srd>). Só a marcação foi acrescentada: as tags de condição `{@condition …}` e as tabelas em Markdown, como nos textos em inglês.

Endereço: <https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1_ES.pdf>.

Licença: Creative Commons Attribution 4.0 International (CC BY 4.0), <https://creativecommons.org/licenses/by/4.0/legalcode>.

Usado em:

- SRD 5.1, textos em espanhol (magias e condições): `content/dnd5e/srd-5.1/i18n/es/spells.json`, `content/dnd5e/srd-5.1/i18n/es/conditions.json`.

### Foundry VTT Brasil

Módulo de tradução do sistema D&D 5e para o Foundry VTT, mantido pela comunidade Foundry VTT Brasil. O texto traduzido é Open Game Content sob a Open Game License v1.0a, como o módulo declara; o texto completo da licença, com a seção 15 (Copyright Notice), está no arquivo indicado abaixo. Os nomes de classe são enviados ao Weblate por `npm run content:foundry-class-names`; os demais textos foram conferidos com o inglês, receberam a marcação do RPG World e entraram pelo Weblate. Agradecemos a Cauã Pessoa e a todas as pessoas que contribuíram com essa tradução.

Endereço: <https://gitlab.com/fvtt-brasil/dnd5e>.

Licença do texto: Open Game License v1.0a (OGL 1.0a).

Texto completo da licença: [`content/dnd5e/OGL-1.0a.txt`](content/dnd5e/OGL-1.0a.txt).

A licença MIT abaixo cobre só o código do módulo:

```text
MIT License

Copyright (c) 2020 Cauã Pessoa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Usado em:

- SRD 5.1, textos em português (magias, itens e classes): `content/dnd5e/srd-5.1/i18n/pt/spells.json`, `content/dnd5e/srd-5.1/i18n/pt/items.json`, `content/dnd5e/srd-5.1/i18n/pt/classes.json`.
- SRD 5.2.1, textos em português (magias e classes; só os nomes cujo original em inglês não mudou do 5.1): `content/dnd5e/srd-5.2/i18n/pt/spells.json`, `content/dnd5e/srd-5.2/i18n/pt/classes.json`.

### decito/dnd5e-pt-br

Módulo "Translation: Português (Brasil) \[D&D 5E\](SRD)" para o Foundry VTT, de decito, java3040 e MagelaCE. Continua o módulo do Foundry VTT Brasil e traduz material do System Reference Document 5.2 da Wizards of the Coast LLC (CC BY 4.0, atribuição do SRD 5.2.1 acima). Os nomes de classes, subclasses e características que não vêm do Foundry VTT Brasil são sugeridos a partir deste módulo; eles são enviados ao Weblate por `npm run content:foundry-class-names` e só entram depois de conferidos.

Endereço: <https://github.com/decito/dnd5e-pt-br>.

Licença: o repositório não declara uma licença própria para o texto traduzido.

Usado em:

- SRD 5.2.1, textos em português (classes; nomes de classes, subclasses e características): `content/dnd5e/srd-5.2/i18n/pt/classes.json`.

### translate-dnd5e-sdr2-es

Módulo "D&D 5e SRD 2024 Spanish Translation" para o Foundry VTT, de [foundryvtt-sinregistrar](https://github.com/foundryvtt-sinregistrar), que incorpora material do System Reference Document 5.2.1 da Wizards of the Coast LLC (CC BY 4.0, atribuição acima). Os nomes de classe são enviados ao Weblate por `npm run content:foundry-class-names`; os demais textos foram conferidos com o inglês e entraram pelo Weblate. Só a forma foi adaptada: cada texto foi associado ao conteúdo correspondente do RPG World pelo nome em inglês, recebeu a marcação do RPG World (tags e tabelas) e teve corrigidos erros de extração, como palavras partidas por hífen.

Endereço: <https://github.com/foundryvtt-sinregistrar/translate-dnd5e-sdr2-es>.

Licença: Creative Commons Attribution 4.0 International (CC BY 4.0), <https://creativecommons.org/licenses/by/4.0/legalcode>.

Usado em:

- SRD 5.2.1, textos em espanhol (magias, itens e classes): `content/dnd5e/srd-5.2/i18n/es/spells.json`, `content/dnd5e/srd-5.2/i18n/es/items.json`, `content/dnd5e/srd-5.2/i18n/es/classes.json`.
- SRD 5.2.1, textos em espanhol (condições; só os nomes): `content/dnd5e/srd-5.2/i18n/es/conditions.json`.

### Comunidade do RPG World

Traduções feitas pela equipe e por voluntários, com apoio de tradução automática, que entraram pelo Crowdin e pelo Weblate e são revisadas no Weblate. São adaptações do SRD, sob a CC BY 4.0 do original, e não têm licença própria.

Endereço: <https://hosted.weblate.org/engage/rpgworldapp/>.

Usado em:

- SRD 5.1, textos em português (magias, itens, condições, classes, espécies, antecedentes, talentos, características opcionais, idiomas, ações, estados, doenças, armadilhas, criaturas, sentidos e regras): `content/dnd5e/srd-5.1/i18n/pt/spells.json`, `content/dnd5e/srd-5.1/i18n/pt/items.json`, `content/dnd5e/srd-5.1/i18n/pt/conditions.json`, `content/dnd5e/srd-5.1/i18n/pt/classes.json`, `content/dnd5e/srd-5.1/i18n/pt/species.json`, `content/dnd5e/srd-5.1/i18n/pt/backgrounds.json`, `content/dnd5e/srd-5.1/i18n/pt/feats.json`, `content/dnd5e/srd-5.1/i18n/pt/optional-features.json`, `content/dnd5e/srd-5.1/i18n/pt/languages.json`, `content/dnd5e/srd-5.1/i18n/pt/actions.json`, `content/dnd5e/srd-5.1/i18n/pt/statuses.json`, `content/dnd5e/srd-5.1/i18n/pt/diseases.json`, `content/dnd5e/srd-5.1/i18n/pt/traps.json`, `content/dnd5e/srd-5.1/i18n/pt/creatures.json`, `content/dnd5e/srd-5.1/i18n/pt/senses.json`, `content/dnd5e/srd-5.1/i18n/pt/rules.json`.
- SRD 5.1, textos em espanhol (itens e classes): `content/dnd5e/srd-5.1/i18n/es/items.json`, `content/dnd5e/srd-5.1/i18n/es/classes.json`.
- SRD 5.1, textos em sueco (magias, itens, condições e classes): `content/dnd5e/srd-5.1/i18n/sv/spells.json`, `content/dnd5e/srd-5.1/i18n/sv/items.json`, `content/dnd5e/srd-5.1/i18n/sv/conditions.json`, `content/dnd5e/srd-5.1/i18n/sv/classes.json`.
- SRD 5.1, textos em turco (magias, itens, condições e classes): `content/dnd5e/srd-5.1/i18n/tr/spells.json`, `content/dnd5e/srd-5.1/i18n/tr/items.json`, `content/dnd5e/srd-5.1/i18n/tr/conditions.json`, `content/dnd5e/srd-5.1/i18n/tr/classes.json`.
- SRD 5.2.1, textos em português (magias, itens, condições, classes, espécies, antecedentes, talentos, características opcionais, idiomas, maestrias de armas, regras, ações, estados, doenças, armadilhas, perigos, criaturas e sentidos): `content/dnd5e/srd-5.2/i18n/pt/spells.json`, `content/dnd5e/srd-5.2/i18n/pt/items.json`, `content/dnd5e/srd-5.2/i18n/pt/conditions.json`, `content/dnd5e/srd-5.2/i18n/pt/classes.json`, `content/dnd5e/srd-5.2/i18n/pt/species.json`, `content/dnd5e/srd-5.2/i18n/pt/backgrounds.json`, `content/dnd5e/srd-5.2/i18n/pt/feats.json`, `content/dnd5e/srd-5.2/i18n/pt/optional-features.json`, `content/dnd5e/srd-5.2/i18n/pt/languages.json`, `content/dnd5e/srd-5.2/i18n/pt/weapon-masteries.json`, `content/dnd5e/srd-5.2/i18n/pt/rules.json`, `content/dnd5e/srd-5.2/i18n/pt/actions.json`, `content/dnd5e/srd-5.2/i18n/pt/statuses.json`, `content/dnd5e/srd-5.2/i18n/pt/diseases.json`, `content/dnd5e/srd-5.2/i18n/pt/traps.json`, `content/dnd5e/srd-5.2/i18n/pt/hazards.json`, `content/dnd5e/srd-5.2/i18n/pt/creatures.json`, `content/dnd5e/srd-5.2/i18n/pt/senses.json`.
- SRD 5.2.1, textos em sueco (magias, itens, condições e classes): `content/dnd5e/srd-5.2/i18n/sv/spells.json`, `content/dnd5e/srd-5.2/i18n/sv/items.json`, `content/dnd5e/srd-5.2/i18n/sv/conditions.json`, `content/dnd5e/srd-5.2/i18n/sv/classes.json`.
- SRD 5.2.1, textos em turco (magias, itens, condições e classes): `content/dnd5e/srd-5.2/i18n/tr/spells.json`, `content/dnd5e/srd-5.2/i18n/tr/items.json`, `content/dnd5e/srd-5.2/i18n/tr/conditions.json`, `content/dnd5e/srd-5.2/i18n/tr/classes.json`.

## Game Icons

Ícones de <https://game-icons.net> por Lorc, Delapouite e colaboradores, licenciados sob
Creative Commons Attribution 3.0 (CC BY 3.0), disponível em
<https://creativecommons.org/licenses/by/3.0/>.

Usado em: ícones de jogo da interface (`src/frontend/constants/game-icons.svg`), inclusive as
imagens padrão dos itens.

## Dados 3D

O modo "Dados 3D" das rolagens usa duas bibliotecas sob a licença MIT, cujo texto acompanha cada
pacote: [three.js](https://github.com/mrdoob/three.js) (Copyright © 2010-2026 three.js authors) e
[cannon-es](https://github.com/pmndrs/cannon-es) (Copyright (c) 2015 cannon.js Authors). Os dados
são desenhados pelo próprio app, sem imagens nem modelos de terceiros.

## Marcas

O RPG World não é afiliado, endossado nem patrocinado pela Wizards of the Coast. Dungeons & Dragons
e D&D são marcas da Wizards of the Coast LLC.
