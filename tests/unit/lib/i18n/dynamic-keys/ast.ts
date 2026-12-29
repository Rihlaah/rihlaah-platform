import tseslint from 'typescript-eslint';

// Card #703: a small reader of the syntax tree typescript-eslint builds. The project compiles
// with TypeScript 7, which has no JavaScript API, so the tests read the tree of the parser
// that ESLint already uses.

export interface AstNode {
  type: string;
  range: [number, number];
  loc: { start: { line: number } };
  [key: string]: unknown;
}

export interface ParsedSource {
  root: AstNode;
  text: string;
}

function isNode(value: unknown): value is AstNode {
  return typeof value === 'object' && value !== null && typeof (value as AstNode).type === 'string';
}

// The package types declare a parser with one argument; the real one also takes options.
const parser = tseslint.parser as unknown as {
  parseForESLint: (text: string, options: object) => { ast: unknown };
};

export function parseSource(text: string): ParsedSource {
  const { ast } = parser.parseForESLint(text, {
    ecmaFeatures: { jsx: true },
    range: true,
    loc: true,
  });
  return { root: ast as unknown as AstNode, text };
}

export function child(node: AstNode, field: string): AstNode | null {
  const value = node[field];
  return isNode(value) ? value : null;
}

export function children(node: AstNode, field: string): AstNode[] {
  const value = node[field];
  return Array.isArray(value) ? value.filter(isNode) : [];
}

export function walk(node: AstNode, visit: (node: AstNode) => void): void {
  visit(node);
  for (const [field, value] of Object.entries(node)) {
    if (field === 'parent' || field === 'loc' || field === 'range') {
      continue;
    }
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
      if (isNode(item)) {
        walk(item, visit);
      }
    }
  }
}

export function textOf(node: AstNode, source: ParsedSource): string {
  return source.text.slice(node.range[0], node.range[1]);
}

export function nameOf(node: AstNode | null): string | null {
  return node && node.type === 'Identifier' ? String(node.name) : null;
}
