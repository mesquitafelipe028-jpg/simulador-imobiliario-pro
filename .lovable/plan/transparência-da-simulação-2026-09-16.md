# Transparência da simulação

## Objetivo
Deixar claro que os resultados são estimativas matemáticas, adicionar uma comparação manual com a Caixa e informar o indexador sem alterar nenhum cálculo.

## Alterações
- Renomear o painel de resultados para “Simulação Matemática” e identificar juros e total das parcelas como estimados.
- Exibir uma observação curta abaixo desses totais informando que não são valores definitivos de contrato.
- Adicionar o seletor informativo “Indexador”, com “Sem indexador” e “TR”. A seleção não será enviada ao motor de cálculo.
- Adicionar a seção opcional “Referência da Simulação Caixa”, com preenchimento manual de parcela, prazo e total para comparação visual lado a lado.
- Exibir o aviso legal junto aos resultados; ao selecionar TR, acrescentar o alerta específico de que a correção não está incluída.
- Incluir no PDF o indexador, a referência manual preenchida, os rótulos estimados e o mesmo aviso legal.

## Detalhes técnicos
- Os novos valores ficarão apenas no estado da interface e serão repassados ao relatório impresso.
- A chamada existente do simulador e todos os parâmetros usados por SAC, PRICE, aportes, FGTS, gráfico e tabela permanecerão intactos.
- Validar a tela e o PDF, além da checagem de tipos, sem alterar o motor financeiro.
