import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { type AstNode, child, children, nameOf, type ParsedSource, parseSource, walk } from './ast';
import { ROOT } from './scan';

// Card #703: reads the values a dynamic key can take straight from the source file that
// declares them (a const array, a map, a union type), so the registry never copies a list
// that could then drift from the code.

const sourceCache = new Map<string, ParsedSource>();
const constantCache = new Map<string, Map<string, string>>();

function sourceOf(file: string): ParsedSource {
  const cached = sourceCache.get(file);
  if (cached) {
    return cached;
  }
  const parsed = parseSource(readFileSync(path.join(ROOT, file), 'utf8'));
  sourceCache.set(file, parsed);
  return parsed;
}

function stringOf(node: AstNode): string | null {
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  const isPlainTemplate =
    node.type === 'TemplateLiteral' && children(node, 'expressions').length === 0;
  const [quasi] = isPlainTemplate ? children(node, 'quasis') : [];
  return quasi ? String((quasi.value as { cooked: string }).cooked) : null;
}

/** `const NAME = 'text'` anywhere in the file: the value of a name used inside a map. */
function constantsOf(file: string): Map<string, string> {
  const cached = constantCache.get(file);
  if (cached) {
    return cached;
  }
  const constants = new Map<string, string>();
  walk(sourceOf(file).root, (node) => {
    const name = node.type === 'VariableDeclarator' ? nameOf(child(node, 'id')) : null;
    const init = name ? child(node, 'init') : null;
    const value = init ? stringOf(init) : null;
    if (name && value !== null) {
      constants.set(name, value);
    }
  });
  constantCache.set(file, constants);
  return constants;
}

function declarationOf(file: string, name: string): AstNode {
  let found: AstNode | null = null;
  walk(sourceOf(file).root, (node) => {
    const declares =
      (node.type === 'VariableDeclarator' || node.type === 'TSTypeAliasDeclaration') &&
      nameOf(child(node, 'id')) === name;
    if (declares && !found) {
      found = node;
    }
  });
  if (!found) {
    throw new Error(`${file} declares no "${name}"`);
  }
  return found;
}

function initializerOf(file: string, name: string): AstNode {
  const init = child(declarationOf(file, name), 'init');
  if (!init) {
    throw new Error(`${file}: "${name}" has no initializer`);
  }
  return init;
}

function collect(root: AstNode, pick: (node: AstNode) => string | null): string[] {
  const found: string[] = [];
  walk(root, (node) => {
    const value = pick(node);
    if (value !== null) {
      found.push(value);
    }
  });
  return [...new Set(found)];
}

function propertyKeyOf(node: AstNode): AstNode | null {
  return node.type === 'Property' && node.computed !== true ? child(node, 'key') : null;
}

/**
 * Every string that appears as a value (array element, property value, ternary branch) in
 * `const name`; a name that is a string constant of the same file counts as its text.
 */
export function valuesOf(file: string, name: string): string[] {
  const declaration = initializerOf(file, name);
  const propertyKeys = new Set<AstNode>();
  walk(declaration, (node) => {
    const key = node.type === 'Property' ? child(node, 'key') : null;
    if (key) {
      propertyKeys.add(key);
    }
  });
  const constants = constantsOf(file);
  return collect(declaration, (node) => {
    if (propertyKeys.has(node)) {
      return null;
    }
    const identifier = node.type === 'Identifier' ? String(node.name) : null;
    return stringOf(node) ?? (identifier ? (constants.get(identifier) ?? null) : null);
  });
}

/** The property names of the object literal in `const name`. */
export function keysOf(file: string, name: string): string[] {
  return collect(initializerOf(file, name), (node) => {
    const key = propertyKeyOf(node);
    return key ? (nameOf(key) ?? stringOf(key)) : null;
  });
}

/** The property names of the object literal in `const name`, without those of nested objects. */
export function topKeysOf(file: string, name: string): string[] {
  let object = initializerOf(file, name);
  while (object.type !== 'ObjectExpression' && child(object, 'expression')) {
    object = child(object, 'expression') as AstNode;
  }
  return children(object, 'properties').flatMap((property) => {
    const key = propertyKeyOf(property);
    return key ? (nameOf(key) ?? stringOf(key) ?? []) : [];
  });
}

/** The members of the string union `type name = 'a' | 'b'`. */
export function unionOf(file: string, name: string): string[] {
  const annotation = child(declarationOf(file, name), 'typeAnnotation');
  if (!annotation) {
    throw new Error(`${file}: "${name}" is not a type alias`);
  }
  return collect(annotation, (node) => {
    const literal = node.type === 'TSLiteralType' ? child(node, 'literal') : null;
    return literal ? stringOf(literal) : null;
  });
}

/** Every plain string key that the calls of `callee` in `file` ask for (`translate('male')`). */
export function literalKeysIn(file: string, callee = 'translate'): string[] {
  return collect(sourceOf(file).root, (node) => {
    const [first] = node.type === 'CallExpression' ? children(node, 'arguments') : [];
    const isTranslatorCall = nameOf(child(node, 'callee')) === callee;
    return first && isTranslatorCall ? stringOf(first) : null;
  });
}

/** The string values of every property called `property` inside `const name`. */
export function propertyValuesOf(file: string, name: string, property: string): string[] {
  const constants = constantsOf(file);
  return collect(initializerOf(file, name), (node) => {
    const key = propertyKeyOf(node);
    const isWanted = key !== null && (nameOf(key) ?? stringOf(key)) === property;
    const value = isWanted ? child(node, 'value') : null;
    const identifier = value && value.type === 'Identifier' ? String(value.name) : null;
    return value
      ? (stringOf(value) ?? (identifier ? (constants.get(identifier) ?? null) : null))
      : null;
  });
}

type CatalogNode = { [key: string]: string | CatalogNode };

function groupsOf(namespace: string): string[] {
  const [file, ...path] = namespace.split('.');
  let node: string | CatalogNode | undefined = JSON.parse(
    readFileSync(`${ROOT}/src/lib/i18n/messages/nl/${file}.json`, 'utf8'),
  ) as CatalogNode;
  for (const part of path) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  if (typeof node !== 'object') {
    throw new Error(`${namespace} is not a group of the catalog`);
  }
  return Object.entries(node)
    .filter(([, value]) => typeof value === 'object')
    .map(([group]) => group);
}

function filesUnder(origin: string): string[] {
  const listed = execFileSync('git', ['ls-files', origin], { cwd: ROOT, encoding: 'utf8' });
  return listed.split('\n').filter((file) => /\.tsx?$/.test(file));
}

/**
 * For a key that travels through state or props from many places: every string in the origin
 * files (a file, or a folder) that starts with a group of the namespace, such as
 * 'flowErrors.generic' for `auth`. Whoever writes a key there is held to the catalog.
 */
export function keyLiteralsIn(origins: string[], namespace: string): string[] {
  const groups = groupsOf(namespace).join('|');
  const pattern = new RegExp(`['"\x60]((?:${groups})(?:\\.[A-Za-z0-9_]+)+)['"\x60]`, 'g');
  const found = new Set<string>();
  for (const file of origins.flatMap(filesUnder)) {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    for (const match of text.matchAll(pattern)) {
      found.add(match[1]);
    }
  }
  return [...found];
}

/** `const NAME = 3`: the number a loop counts to. */
export function numberOf(file: string, name: string): number {
  const init = initializerOf(file, name);
  if (init.type !== 'Literal' || typeof init.value !== 'number') {
    throw new Error(`${file}: "${name}" is not a number`);
  }
  return init.value;
}

/** 1, 2, ... count: the positions of a numbered group in the catalog. */
export function positions(count: number): string[] {
  return Array.from({ length: count }, (_, index) => String(index + 1));
}

/**
 * Capture group 1 of `pattern` in every file under `origins` (a call such as `copy('key')`), except
 * the files below `except`.
 */
export function matchesIn(origins: string[], pattern: RegExp, except?: string): string[] {
  const found = new Set<string>();
  const files = origins.flatMap(filesUnder).filter((file) => !except || !file.startsWith(except));
  for (const file of files) {
    const text = readFileSync(path.join(ROOT, file), 'utf8');
    for (const match of text.matchAll(pattern)) {
      found.add(match[1]);
    }
  }
  return [...found];
}

export interface KnownMessageGroup {
  /** The first argument of `knownMessages(...)`: the catalog namespace of the group. */
  namespace: string;
  /** The key list of the group (written out, or the const array it names). */
  keys: string[];
}

/** Every `knownMessages('namespace', [keys])` call of a file, in source order. */
export function knownMessagesOf(file: string): KnownMessageGroup[] {
  const groups: KnownMessageGroup[] = [];
  walk(sourceOf(file).root, (node) => {
    const callee = node.type === 'CallExpression' ? nameOf(child(node, 'callee')) : null;
    const [namespaceNode, keysNode] = callee === 'knownMessages' ? children(node, 'arguments') : [];
    const namespace = namespaceNode ? stringOf(namespaceNode) : null;
    if (namespace === null || !keysNode) {
      return;
    }
    const keys =
      keysNode.type === 'Identifier'
        ? valuesOf(file, String(keysNode.name))
        : children(keysNode, 'elements').flatMap((element) => stringOf(element) ?? []);
    groups.push({ namespace, keys });
  });
  return groups;
}

/** The second element of every pair in `const name = [['stored', 'key'], ...]`. */
export function pairKeysOf(file: string, name: string): string[] {
  let list = initializerOf(file, name);
  while (list.type !== 'ArrayExpression' && child(list, 'expression')) {
    list = child(list, 'expression') as AstNode;
  }
  return children(list, 'elements').flatMap((pair) => {
    const second = children(pair, 'elements')[1];
    return second ? (stringOf(second) ?? []) : [];
  });
}
