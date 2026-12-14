import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import {
  type AstNode,
  child,
  children,
  nameOf,
  type ParsedSource,
  parseSource,
  textOf,
  walk,
} from './ast';

// Card #703: finds every place in `src` where a translator is called with a key that is not
// a plain string literal (a template string, a variable, a map lookup, a helper's answer).
// Such a key is invisible to translator-keys-exist.test.ts, so dynamic-keys.test.ts makes
// each one name the keys it can ask for.

export const ROOT = path.resolve(__dirname, '../../../../..');

export interface DynamicSite {
  /** `<file>::<callee>(<first argument as written>)`, the identity used by the registry. */
  id: string;
  file: string;
  line: number;
  /** The namespace the translator was opened with in the same top-level statement, if it was. */
  declaredNamespace: string | null;
  /**
   * The keys the call can ask for when they are written out in the call itself (a ternary of
   * two strings) or in a string constant of the same file; null when they come from elsewhere.
   */
  writtenKeys: string[] | null;
}

const TRANSLATOR_FACTORIES = new Set([
  'useTranslations',
  'getTranslations',
  'getRequestTranslator',
  'translatorFor',
  'dutchText',
]);
const TRANSLATOR_NAME = /^(translate[A-Z]\w*|translate|t)$/;
const TRANSLATOR_TYPE = /^(Translate|\w*Translator|Translators)$/;
// Parsing is slow; a file that never names a translator has no site.
const MENTIONS_A_TRANSLATOR = /ranslat|dutchText|\bt\(/;
const MAX_ARGUMENT_LENGTH = 110;
const VARIANT_METHODS = new Set(['rich', 'raw', 'markup']);

function sourceFiles(): string[] {
  return execFileSync('git', ['ls-files', 'src'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((file) => /\.tsx?$/.test(file) && !file.includes('/templates'));
}

function calleeNameOf(call: AstNode): string | null {
  const callee = child(call, 'callee');
  if (!callee) {
    return null;
  }
  if (callee.type === 'Identifier') {
    return nameOf(callee);
  }
  if (callee.type !== 'MemberExpression') {
    return null;
  }
  const method = nameOf(child(callee, 'property'));
  const ownerNode = child(callee, 'object');
  const owner =
    ownerNode?.type === 'MemberExpression'
      ? nameOf(child(ownerNode, 'property'))
      : nameOf(ownerNode);
  return method && VARIANT_METHODS.has(method) && owner ? owner : method;
}

function factoryCallOf(declarator: AstNode): boolean {
  const init = child(declarator, 'init');
  const call = init?.type === 'AwaitExpression' ? child(init, 'argument') : init;
  const callee = call?.type === 'CallExpression' ? child(call, 'callee') : null;
  return TRANSLATOR_FACTORIES.has(nameOf(callee) ?? '');
}

function typedAsTranslator(parameter: AstNode): boolean {
  const annotation = child(parameter, 'typeAnnotation');
  const type = annotation && child(annotation, 'typeAnnotation');
  const reference = type?.type === 'TSTypeReference' ? child(type, 'typeName') : null;
  return TRANSLATOR_TYPE.test(nameOf(reference) ?? '');
}

interface OpenedTranslator {
  name: string;
  namespace: string;
  at: number;
}

function namespaceOpenedBy(declarator: AstNode): string | null {
  const init = child(declarator, 'init');
  const call = init?.type === 'AwaitExpression' ? child(init, 'argument') : init;
  if (call?.type !== 'CallExpression' || !factoryCallOf(declarator)) {
    return null;
  }
  const [first] = children(call, 'arguments');
  if (!first) {
    return '';
  }
  return first.type === 'Literal' && typeof first.value === 'string' ? first.value : null;
}

function openedTranslatorsIn(statement: AstNode): OpenedTranslator[] {
  const opened: OpenedTranslator[] = [];
  walk(statement, (node) => {
    const name = node.type === 'VariableDeclarator' ? nameOf(child(node, 'id')) : null;
    const namespace = name ? namespaceOpenedBy(node) : null;
    if (name && namespace !== null) {
      opened.push({ name, namespace, at: node.range[0] });
    }
  });
  return opened;
}

function declaredNamespaceOf(source: ParsedSource, callee: string, at: number): string | null {
  const statement = children(source.root, 'body').find(
    (candidate) => candidate.range[0] <= at && at <= candidate.range[1],
  );
  const opened = statement ? openedTranslatorsIn(statement) : [];
  const governing = opened.filter((entry) => entry.name === callee && entry.at < at).pop();
  return governing ? governing.namespace : null;
}

function declaredTranslatorNames(source: ParsedSource): Set<string> {
  const names = new Set<string>();
  walk(source.root, (node) => {
    const declaredName = nameOf(child(node, 'id'));
    if (node.type === 'VariableDeclarator' && declaredName && factoryCallOf(node)) {
      names.add(declaredName);
    }
    if (node.type === 'Identifier' && typedAsTranslator(node)) {
      names.add(String(node.name));
    }
  });
  return names;
}

function plainString(node: AstNode): string | null {
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  return null;
}

function constantStrings(source: ParsedSource): Map<string, string> {
  const constants = new Map<string, string>();
  walk(source.root, (node) => {
    const name = node.type === 'VariableDeclarator' ? nameOf(child(node, 'id')) : null;
    const init = name ? child(node, 'init') : null;
    const value = init ? plainString(init) : null;
    if (name && value !== null) {
      constants.set(name, value);
    }
  });
  return constants;
}

function writtenKeysOf(node: AstNode, constants: Map<string, string>): string[] | null {
  const direct = plainString(node);
  if (direct !== null) {
    return [direct];
  }
  if (node.type === 'Identifier') {
    const value = constants.get(String(node.name));
    return value === undefined ? null : [value];
  }
  const branches = [child(node, 'consequent'), child(node, 'alternate')];
  if (node.type !== 'ConditionalExpression' || branches.some((branch) => branch === null)) {
    return null;
  }
  const parts = branches.map((branch) => (branch ? writtenKeysOf(branch, constants) : null));
  return parts.every((part) => part !== null) ? parts.flat().filter((key) => key !== null) : null;
}

function isPlainLiteral(node: AstNode): boolean {
  const isString = node.type === 'Literal' && typeof node.value === 'string';
  return (
    isString || (node.type === 'TemplateLiteral' && children(node, 'expressions').length === 0)
  );
}

export function dynamicSitesOf(file: string): DynamicSite[] {
  const text = readFileSync(path.join(ROOT, file), 'utf8');
  if (!MENTIONS_A_TRANSLATOR.test(text)) {
    return [];
  }
  const source = parseSource(text);
  const declared = declaredTranslatorNames(source);
  const constants = constantStrings(source);
  const sites: DynamicSite[] = [];
  walk(source.root, (node) => {
    const [first] = node.type === 'CallExpression' ? children(node, 'arguments') : [];
    const callee = first ? calleeNameOf(node) : null;
    if (!first || !callee || isPlainLiteral(first)) {
      return;
    }
    if (TRANSLATOR_NAME.test(callee) || declared.has(callee)) {
      const argument = textOf(first, source).replace(/\s+/g, ' ').slice(0, MAX_ARGUMENT_LENGTH);
      sites.push({
        id: `${file}::${callee}(${argument})`,
        file,
        line: node.loc.start.line,
        declaredNamespace: declaredNamespaceOf(source, callee, node.range[0]),
        writtenKeys: writtenKeysOf(first, constants),
      });
    }
  });
  return sites;
}

export function allDynamicSites(): DynamicSite[] {
  return sourceFiles().flatMap(dynamicSitesOf);
}
