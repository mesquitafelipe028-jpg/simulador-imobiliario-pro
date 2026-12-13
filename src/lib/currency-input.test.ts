/**
 * Testes da máscara monetária com centavos (bug reportado em 13/12/2026:
 * vírgula/centavos não eram permitidos e viravam reais inteiros).
 * Rodar: node --test src/lib/currency-input.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  currencyEditingText,
  currencyTypingState,
  parseCurrencyText,
  parseDecimalText,
} from "./currency-input.ts";

test("digitar com vírgula e centavos", () => {
  assert.equal(parseCurrencyText("1234,56"), 1234.56);
  assert.equal(parseCurrencyText("0,50"), 0.5);
  assert.equal(parseCurrencyText("3500,5"), 3500.5);
  assert.equal(parseCurrencyText("3500,"), 3500);
  assert.equal(parseCurrencyText(",50"), 0.5);
});

test("colar valor formatado em pt-BR", () => {
  assert.equal(parseCurrencyText("R$ 1.234,56"), 1234.56);
  assert.equal(parseCurrencyText("R$ 220.000,00"), 220000);
  assert.equal(parseCurrencyText("1.234.567,89"), 1234567.89);
});

test("inteiro sem centavos e ponto de milhar", () => {
  assert.equal(parseCurrencyText("1234"), 1234);
  assert.equal(parseCurrencyText("220000"), 220000);
  assert.equal(parseCurrencyText("220.000"), 220000);
  assert.equal(parseCurrencyText("1.234"), 1234);
});

test("colar com ponto decimal não multiplica", () => {
  assert.equal(parseCurrencyText("1234.56"), 1234.56);
  assert.equal(parseCurrencyText("0.50"), 0.5);
});

test("vazio ou inválido retorna null", () => {
  assert.equal(parseCurrencyText(""), null);
  assert.equal(parseCurrencyText("R$"), null);
  assert.equal(parseCurrencyText(","), null);
});

test("digitação tecla a tecla preserva vírgula e centavos", () => {
  let raw = "";
  for (const key of "3500,50") {
    raw = currencyTypingState(raw + key).text;
  }
  assert.equal(raw, "R$ 3.500,50");
  assert.equal(currencyTypingState(raw).value, 3500.5);
});

test("reler o texto formatado não multiplica o valor (bug de 09/12/2026)", () => {
  let state = currencyTypingState("220000");
  for (let i = 0; i < 5; i++) state = currencyTypingState(state.text);
  assert.equal(state.value, 220000);
  state = currencyTypingState("R$ 1.234,56");
  for (let i = 0; i < 5; i++) state = currencyTypingState(state.text);
  assert.equal(state.value, 1234.56);
});

test("apagar tudo limpa o campo; apagar a vírgula volta a inteiro", () => {
  assert.deepEqual(currencyTypingState(""), { text: "", value: 0 });
  assert.equal(currencyTypingState("R$ 3.500").value, 3500);
  assert.equal(currencyTypingState("R$ 3.500,").text, "R$ 3.500,");
  assert.equal(currencyTypingState("R$ 3.500,").value, 3500);
});

test("centavos limitados a duas casas", () => {
  assert.equal(parseCurrencyText("10,999"), 10.99);
  assert.equal(currencyTypingState("10,999").text, "R$ 10,99");
});

test("texto de edição: inteiro sem ,00, com centavos quando há", () => {
  assert.equal(currencyEditingText(220000), "R$ 220.000");
  assert.equal(currencyEditingText(1234.56), "R$ 1.234,56");
  assert.equal(currencyEditingText(0.5), "R$ 0,50");
  assert.equal(currencyEditingText(0), "");
});

test("decimal pt-BR: vírgula e ponto sem multiplicar", () => {
  assert.equal(parseDecimalText("4,5"), 4.5);
  assert.equal(parseDecimalText("4.5"), 4.5);
  assert.equal(parseDecimalText("1.234,5"), 1234.5);
  assert.equal(parseDecimalText("9,50"), 9.5);
  assert.equal(parseDecimalText(""), null);
});
