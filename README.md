# Simulador Imobiliário Pro

Crie um web app de simulação de amortização de financiamento imobiliário, para um corretor de imóveis usar como ferramenta de vendas em reuniões com clientes (mostrar economia de juros ao vivo durante a negociação).

IDENTIDADE VISUAL:
- Marca pessoal do corretor: @felipemesquita.imoveis
- Paleta principal: azul marinho (navy blue) como cor de destaque, com fundo claro/branco, visual profissional e sério (nicho: financiamento imobiliário, MCMV)
- Espaço de destaque para o nome/handle do corretor no topo (ex: cabeçalho "Simulador de Financiamento — Felipe Mesquita")

FUNCIONALIDADES PRINCIPAIS:
1. Parâmetros do financiamento: valor financiado, taxa de juros (% a.a.), prazo em meses, sistema de amortização (SAC ou PRICE, alternável).
2. Cálculo automático: taxa mensal equivalente, valor da parcela (PRICE) ou parcela decrescente (SAC), total de juros do contrato, total a pagar original.
3. Amortização extraordinária manual: permitir configurar aportes manuais recorrentes (valor, a cada quantos meses, mês do primeiro aporte, opção de limitar até um mês específico) que abatem o saldo devedor.
4. Aportes de FGTS: configuração separada e independente dos aportes manuais (valor por aporte, periodicidade em meses — padrão a cada 24 meses conforme regra do FGTS —, mês do primeiro aporte, opção de limitar até um mês específico).
5. Os dois tipos de amortização (manual e FGTS) devem poder ser usados em conjunto e sempre reduzir o saldo devedor e recalcular toda a tabela de parcelas a partir do momento em que ocorrem.
6. Painel de impacto das amortizações, mostrando: total amortizado (separado por manual e FGTS), economia em juros (R$ e %), novo prazo de quitação (em meses e quantas parcelas a menos), economia percentual sobre o total a pagar.
7. Gráfico de linha comparando a evolução do saldo devedor "sem amortização" vs "com amortização" ao longo do prazo, com destaque visual de onde a dívida é quitada antecipadamente.
8. Tabela de parcelas detalhada (mês a mês), com colunas editáveis para aportes avulsos pontuais (que sobrescrevem o valor recorrente configurado naquele mês específico), mostrando parcela original vs valores corrigidos com amortização.
9. Campo opcional "Nome do Cliente" no topo, para personalizar a simulação quando usada ao vivo com um cliente específico.
10. Botão para exportar/gerar um resumo em PDF da simulação (parâmetros + resultados principais + gráfico), com o nome do cliente e a marca do corretor, para poder enviar depois da reunião.

USO: é uma ferramenta interna do corretor (não precisa de cadastro de usuário nem multi-tenant). Foco em: cálculo confiável, interface limpa e profissional, e fluidez para editar os parâmetros ao vivo durante uma conversa com o cliente (recalculo instantâneo, sem precisar recarregar página).

Comece pela estrutura principal: formulário de parâmetros, tabela de parcelas com SAC/PRICE funcionando corretamente, e o gráfico de saldo devedor. Aportes manuais, FGTS e exportação de PDF podem vir em uma segunda etapa, mas já deixe a arquitetura pronta para esses recálculos incrementais.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://simuladorfelipecorretor.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/754ce506-417f-4169-9549-573ddb8a6142).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
