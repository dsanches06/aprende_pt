import type { CurriculumQuestionDraft } from "./curriculum-draft.js";

/** Número ou operador identificado numa expressão aritmética. */
type ArithmeticToken = number | string;

/** Lê expressões aritméticas limitadas sem executar código JavaScript. */
function tokenizeArithmetic(expression: string): ArithmeticToken[] | undefined {
  /** Elementos válidos identificados na expressão recebida. */
  const tokens: ArithmeticToken[] = [];
  let position = 0;
  /** Padrão reutilizado para reconhecer operandos numéricos. */
  const numberPattern = /\d+(?:[.,]\d+)?/y;

  while (position < expression.length) {
    /** Carácter analisado na posição atual da expressão. */
    const character = expression[position];
    if (character !== undefined && /\s/.test(character)) {
      position += 1;
      continue;
    }

    numberPattern.lastIndex = position;
    /** Correspondência numérica iniciada na posição atual. */
    const numberMatch = numberPattern.exec(expression);
    if (numberMatch) {
      /** Valor numérico normalizado para usar ponto decimal. */
      const value = Number(numberMatch[0].replace(",", "."));
      if (!Number.isFinite(value)) {
        return undefined;
      }
      tokens.push(value);
      position = numberPattern.lastIndex;
      continue;
    }

    if (
      character === "+" ||
      character === "-" ||
      character === "*" ||
      character === "/" ||
      character === "^" ||
      character === "(" ||
      character === ")"
    ) {
      tokens.push(character);
      position += 1;
      continue;
    }
    if (character === "×") {
      tokens.push("*");
      position += 1;
      continue;
    }
    if (character === "÷") {
      tokens.push("/");
      position += 1;
      continue;
    }

    return undefined;
  }

  return tokens.length > 0 ? tokens : undefined;
}

/** Avalia operações aritméticas básicas com precedência e parênteses. */
function evaluateArithmetic(expression: string): number | undefined {
  /** Tokens produzidos pelo analisador lexical da expressão. */
  const parsedTokens = tokenizeArithmetic(expression);
  if (!parsedTokens) {
    return undefined;
  }
  /** Tokens consumidos pelos analisadores de precedência. */
  const tokens: ArithmeticToken[] = parsedTokens;

  let position = 0;

  /** Analisa números e expressões delimitadas por parênteses. */
  function parsePrimary(): number {
    /** Token na posição atual do analisador. */
    const token = tokens[position];
    if (typeof token === "number") {
      position += 1;
      return token;
    }
    if (token === "(") {
      position += 1;
      /** Resultado da expressão contida entre parênteses. */
      const value = parseExpression();
      if (tokens[position] !== ")") {
        throw new Error("Parêntese sem fecho.");
      }
      position += 1;
      return value;
    }
    throw new Error("Operando esperado.");
  }

  /** Analisa uma potência e a sua associação à direita. */
  function parsePower(): number {
    /** Valor base da potência atual. */
    const base = parsePrimary();
    if (tokens[position] !== "^") {
      return base;
    }

    position += 1;
    return base ** parseUnary();
  }

  /** Analisa sinais unários antes de uma potência ou operando. */
  function parseUnary(): number {
    /** Sinal unário, se existir, na posição atual. */
    const token = tokens[position];
    if (token === "+") {
      position += 1;
      return parseUnary();
    }
    if (token === "-") {
      position += 1;
      return -parseUnary();
    }
    return parsePower();
  }

  /** Analisa multiplicações e divisões antes de somas e subtrações. */
  function parseTerm(): number {
    /** Acumulador das operações do termo atual. */
    let value = parseUnary();
    while (tokens[position] === "*" || tokens[position] === "/") {
      /** Operador multiplicativo encontrado na expressão. */
      const operator = tokens[position];
      position += 1;
      /** Operando seguinte ao operador multiplicativo. */
      const next = parseUnary();
      if (operator === "/" && next === 0) {
        throw new Error("Divisão por zero.");
      }
      value = operator === "*" ? value * next : value / next;
    }
    return value;
  }

  /** Analisa somas e subtrações da expressão. */
  function parseExpression(): number {
    /** Acumulador das operações da expressão atual. */
    let value = parseTerm();
    while (tokens[position] === "+" || tokens[position] === "-") {
      /** Operador aditivo encontrado na expressão. */
      const operator = tokens[position];
      position += 1;
      /** Termo seguinte ao operador aditivo. */
      const next = parseTerm();
      value = operator === "+" ? value + next : value - next;
    }
    return value;
  }

  try {
    /** Resultado final calculado pela expressão analisada. */
    const value = parseExpression();
    if (position !== tokens.length || !Number.isFinite(value)) {
      return undefined;
    }
    return value;
  } catch {
    return undefined;
  }
}

/** Extrai o último cálculo numérico explícito de uma explicação. */
function finalArithmeticEquality(
  explanation: string,
): { calculatedValue: number; statedValue: number } | undefined {
  /** Último sinal de igualdade usado na explicação. */
  const equalsIndex = explanation.lastIndexOf("=");
  if (equalsIndex < 0) {
    return undefined;
  }

  /** Texto à direita da igualdade, onde se espera o resultado declarado. */
  const rightSide = explanation.slice(equalsIndex + 1).trim();
  /** Resultado numérico declarado no final da explicação. */
  const numericMatch =
    /^(?:≈\s*)?([+-]?\d+(?:[.,]\d+)?)(?:\s*[.;]?\s*)$/.exec(rightSide);
  if (!numericMatch?.[1]) {
    return undefined;
  }

  /** Texto à esquerda da igualdade que pode conter o cálculo. */
  const leftSide = explanation.slice(0, equalsIndex);
  let expressionStart = leftSide.length;
  while (expressionStart > 0) {
    /** Carácter analisado ao extrair a expressão do lado esquerdo. */
    const character = leftSide[expressionStart - 1];
    if (character === undefined || !/[\d.,\s()+\-*/×÷^]/.test(character)) {
      break;
    }
    expressionStart -= 1;
  }

  /** Expressão aritmética extraída da explicação. */
  const expression = leftSide.slice(expressionStart).trim();
  if (!/[+\-*/×÷^]/.test(expression)) {
    return undefined;
  }

  /** Valor calculado com as regras aritméticas suportadas. */
  const calculatedValue = evaluateArithmetic(expression);
  /** Valor numérico apresentado após a igualdade. */
  const statedValue = Number(numericMatch[1].replace(",", "."));
  if (calculatedValue === undefined || !Number.isFinite(statedValue)) {
    return undefined;
  }

  return { calculatedValue, statedValue };
}

/** Compara respostas numéricas com o cálculo explícito final da explicação. */
export function validateArithmeticAnswerConsistency(
  question: CurriculumQuestionDraft,
  path: string,
): void {
  if (
    typeof question.correctAnswer !== "string" &&
    typeof question.correctAnswer !== "number"
  ) {
    return;
  }

  /** Cálculo final explícito identificado na explicação. */
  const equality = finalArithmeticEquality(question.explanationAnswer);
  if (!equality) {
    return;
  }

  /** Resposta correta convertida para texto antes da normalização. */
  const answerText =
    typeof question.correctAnswer === "number"
      ? String(question.correctAnswer)
      : question.correctAnswer.trim();
  /** Parte numérica da resposta correta, se estiver num formato suportado. */
  const answerMatch = /^(?:≈\s*)?([+-]?\d+(?:[.,]\d+)?)$/.exec(answerText);
  if (!answerMatch?.[1]) {
    return;
  }

  /** Valor numérico normalizado da resposta correta. */
  const answerValue = Number(answerMatch[1].replace(",", "."));
  /** Tolerância relativa usada para comparar resultados decimais. */
  const tolerance = 1e-9 * Math.max(1, Math.abs(answerValue));
  if (
    Math.abs(equality.calculatedValue - equality.statedValue) > tolerance ||
    Math.abs(equality.statedValue - answerValue) > tolerance
  ) {
    throw new Error(
      `${path}.correctAnswer não coincide com o cálculo numérico explícito da explicação.`,
    );
  }
}
