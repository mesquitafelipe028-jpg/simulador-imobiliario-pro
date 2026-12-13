/**
 * Parsing/formatação de valores digitados em pt-BR (com centavos).
 *
 * Bug corrigido em 13/12/2026: a máscara antiga descartava tudo que não era
 * dígito (`replace(/\D/g, "")`), então a vírgula sumia e os centavos viravam
 * reais inteiros — "1.234,56" virava 123456 e não era possível digitar
 * centavos. Aqui a vírgula é o separador decimal e o ponto é milhar, como no
 * formato brasileiro; reler o texto formatado ("R$ 220.000,00") devolve o
 * mesmo valor, sem multiplicar a cada tecla (bug antigo de 09/12/2026).
 */

const MAX_INTEGER_DIGITS = 12;

/**
 * Interpreta um texto de valor em reais: "1234,56", "1.234,56",
 * "R$ 1.234,56", "0,50", "1234" (inteiro), "220.000" (milhar) e também
 * "1234.56" colado com ponto decimal. Retorna null se não houver número.
 */
export function parseCurrencyText(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (cleaned === "" || cleaned === "," || cleaned === ".") return null;

  let integerDigits: string;
  let decimalDigits = "";

  if (cleaned.includes(",")) {
    const comma = cleaned.lastIndexOf(",");
    integerDigits = cleaned.slice(0, comma).replace(/\D/g, "");
    decimalDigits = cleaned
      .slice(comma + 1)
      .replace(/\D/g, "")
      .slice(0, 2);
  } else if (/^\d+\.\d{1,2}$/.test(cleaned) && !/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    // Ponto decimal colado de outra fonte ("1234.56", "0.50").
    const dot = cleaned.indexOf(".");
    integerDigits = cleaned.slice(0, dot);
    decimalDigits = cleaned.slice(dot + 1);
  } else {
    // Só dígitos e pontos de milhar ("220000", "220.000", "1.234.567").
    integerDigits = cleaned.replace(/\D/g, "");
  }

  if (integerDigits === "" && decimalDigits === "") return null;
  const integer = integerDigits === "" ? 0 : Number(integerDigits.slice(0, MAX_INTEGER_DIGITS));
  const cents = decimalDigits === "" ? 0 : Number(decimalDigits.padEnd(2, "0"));
  return integer + cents / 100;
}

/**
 * Estado do campo enquanto digita: texto agrupado em pt-BR preservando a
 * vírgula e os centavos digitados (inclusive "1.234," e "1.234,5"), e o
 * valor numérico correspondente. Apagar tudo devolve texto vazio e valor 0.
 */
export function currencyTypingState(raw: string): { text: string; value: number } {
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (cleaned === "") return { text: "", value: 0 };

  const hasComma = cleaned.includes(",");
  const value = parseCurrencyText(cleaned) ?? 0;

  let integerDigits: string;
  let decimalDigits: string | null = null;
  if (hasComma) {
    const comma = cleaned.lastIndexOf(",");
    integerDigits = cleaned.slice(0, comma).replace(/\D/g, "");
    decimalDigits = cleaned
      .slice(comma + 1)
      .replace(/\D/g, "")
      .slice(0, 2);
  } else if (/^\d+\.\d{1,2}$/.test(cleaned) && !/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    const dot = cleaned.indexOf(".");
    integerDigits = cleaned.slice(0, dot);
    decimalDigits = cleaned.slice(dot + 1);
  } else {
    integerDigits = cleaned.replace(/\D/g, "");
  }

  integerDigits = integerDigits.replace(/^0+(?=\d)/, "").slice(0, MAX_INTEGER_DIGITS);
  if (integerDigits === "") integerDigits = "0";
  const grouped = Number(integerDigits).toLocaleString("pt-BR");
  const text = decimalDigits == null ? `R$ ${grouped}` : `R$ ${grouped},${decimalDigits}`;
  return { text, value };
}

/** Texto de edição de um valor já conhecido (sem ",00" em valor inteiro). */
export function currencyEditingText(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "";
  const rounded = Math.round(value * 100) / 100;
  const integer = Math.trunc(rounded);
  const cents = Math.round((rounded - integer) * 100);
  const grouped = integer.toLocaleString("pt-BR");
  return cents === 0 ? `R$ ${grouped}` : `R$ ${grouped},${String(cents).padStart(2, "0")}`;
}

/**
 * Número decimal digitado em pt-BR ("4,5", "1.234,5", "4.5" colado).
 * A versão antiga removia o ponto sempre: "4.5" virava 45.
 */
export function parseDecimalText(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, "").replace(/[^\d.,-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === "," || cleaned === ".") return null;
  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if ((cleaned.match(/\./g) ?? []).length > 1) {
    normalized = cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}
