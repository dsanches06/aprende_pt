import type { CurriculumQuestionDraft } from "./curriculum-draft.js";

type ArithmeticToken = number | string;

/** Lê expressões aritméticas limitadas sem executar código JavaScript. */
function tokenizeArithmetic(expression: string): ArithmeticToken[] | undefined {
  const tokens: ArithmeticToken[] = [];
  let position = 0;
  const numberPattern = /\d+(?:[.,]\d+)?/y;

  while (position < expression.length) {
    const character = expression[position];
    if (character !== undefined && /\s/.test(character)) {
      position += 1;
      continue;
    }

    numberPattern.lastIndex = position;
    const numberMatch = numberPattern.exec(expression);
    if (numberMatch) {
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
  const parsedTokens = tokenizeArithmetic(expression);
  if (!parsedTokens) {
    return undefined;
  }
  const tokens: ArithmeticToken[] = parsedTokens;

  let position = 0;

  function parsePrimary(): number {
    const token = tokens[position];
    if (typeof token === "number") {
      position += 1;
      return token;
    }
    if (token === "(") {
      position += 1;
      const value = parseExpression();
      if (tokens[position] !== ")") {
        throw new Error("Parêntese sem fecho.");
      }
      position += 1;
      return value;
    }
    throw new Error("Operando esperado.");
  }

  function parsePower(): number {
    const base = parsePrimary();
    if (tokens[position] !== "^") {
      return base;
    }

    position += 1;
    return base ** parseUnary();
  }

  function parseUnary(): number {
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

  function parseTerm(): number {
    let value = parseUnary();
    while (tokens[position] === "*" || tokens[position] === "/") {
      const operator = tokens[position];
      position += 1;
      const next = parseUnary();
      if (operator === "/" && next === 0) {
        throw new Error("Divisão por zero.");
      }
      value = operator === "*" ? value * next : value / next;
    }
    return value;
  }

  function parseExpression(): number {
    let value = parseTerm();
    while (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position];
      position += 1;
      const next = parseTerm();
      value = operator === "+" ? value + next : value - next;
    }
    return value;
  }

  try {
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
  const equalsIndex = explanation.lastIndexOf("=");
  if (equalsIndex < 0) {
    return undefined;
  }

  const rightSide = explanation.slice(equalsIndex + 1).trim();
  const numericMatch =
    /^(?:≈\s*)?([+-]?\d+(?:[.,]\d+)?)(?:\s*[.;]?\s*)$/.exec(rightSide);
  if (!numericMatch?.[1]) {
    return undefined;
  }

  const leftSide = explanation.slice(0, equalsIndex);
  let expressionStart = leftSide.length;
  while (expressionStart > 0) {
    const character = leftSide[expressionStart - 1];
    if (character === undefined || !/[\d.,\s()+\-*/×÷^]/.test(character)) {
      break;
    }
    expressionStart -= 1;
  }

  const expression = leftSide.slice(expressionStart).trim();
  if (!/[+\-*/×÷^]/.test(expression)) {
    return undefined;
  }

  const calculatedValue = evaluateArithmetic(expression);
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

  const equality = finalArithmeticEquality(question.explanationAnswer);
  if (!equality) {
    return;
  }

  const answerText =
    typeof question.correctAnswer === "number"
      ? String(question.correctAnswer)
      : question.correctAnswer.trim();
  const answerMatch = /^(?:≈\s*)?([+-]?\d+(?:[.,]\d+)?)$/.exec(answerText);
  if (!answerMatch?.[1]) {
    return;
  }

  const answerValue = Number(answerMatch[1].replace(",", "."));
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
