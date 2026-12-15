/** Placement policy: documents carry data; independent implementations live in runtime. */
import path from 'node:path';
import ts from 'typescript';
import {
  assertLiteralModuleRequests,
  matchingAlias,
  parseScript,
  parseScriptTree,
  resourcePath,
} from './corpus.js';
import { aliases } from './registry.js';
import { styleFile } from './source-files.js';

/** Navigation is executable metadata, not a restricted JavaScript dialect. */
function navigationSourceError(
  file: string,
  content: string,
  tree: ts.SourceFile,
): string | undefined {
  assertLiteralModuleRequests(tree);
  const visit = (node: ts.Node): string | undefined => {
    if (
      ts.isJsxElement(node) ||
      ts.isJsxSelfClosingElement(node) ||
      ts.isJsxFragment(node)
    )
      return `line ${tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1}: JSX belongs in src or theme, not navigation metadata`;
    return ts.forEachChild(node, visit);
  };
  const jsxError = visit(tree);
  if (jsxError) return jsxError;
  // Synchronization loads these transforms in native Node, before Rspress binds
  // website aliases. The registry identifies namespaces, not navigation policy.
  // Package and stylesheet checks separately reject rendering dependencies.
  for (const record of parseScript(file, content)) {
    if (
      record.bindings.length &&
      record.bindings.every((binding) => binding.typeOnly)
    )
      continue;
    const request = resourcePath(record.specifier);
    if (matchingAlias(request, aliases))
      return `line ${record.line}: website alias "${record.specifier}" is unavailable during navigation metadata synchronization`;
    if (
      /^(?:react|react-dom|@rspress\/(?:runtime|theme-default|core\/(?:runtime|theme(?:-original)?)))(?:\/|$)/.test(
        request,
      ) ||
      styleFile.test(request)
    )
      return `line ${record.line}: rendering dependency "${record.specifier}" belongs in src or theme, not navigation metadata`;
  }
  return undefined;
}

/**
 * Accept literal data, local constant composition and erased types. `_meta.js`
 * uses the separate navigation policy. No source is executed, and a filename
 * containing "data" grants no permission.
 *
 * Ordinary data modules use a bounded syntax subset. Every statement and nested
 * value must match an allowed shape; unrecognized syntax is rejected. Local
 * value export lists follow their constant declarations.
 */
export function documentationSourceError(
  file: string,
  content: string,
): string | undefined {
  if (styleFile.test(file)) return 'component styles belong in src or theme';
  const tree = parseScriptTree(file, content);
  if (path.basename(file) === '_meta.js')
    return navigationSourceError(file, content, tree);
  // Recursively validate values: an object is data only if its values are data
  // too. `names` contains previously accepted locals, so `{ first }` can reuse
  // a local constant without allowing arbitrary globals or imported values.
  const expression = (
    node: ts.Expression,
    names: ReadonlySet<string>,
  ): boolean => {
    if (
      ts.isLiteralExpression(node) ||
      [
        ts.SyntaxKind.TrueKeyword,
        ts.SyntaxKind.FalseKeyword,
        ts.SyntaxKind.NullKeyword,
      ].includes(node.kind)
    )
      return true;
    if (ts.isIdentifier(node)) return names.has(node.text);
    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node) ||
      ts.isTypeAssertionExpression(node)
    )
      return expression(node.expression, names);
    if (ts.isPrefixUnaryExpression(node))
      return (
        [
          ts.SyntaxKind.MinusToken,
          ts.SyntaxKind.PlusToken,
          ts.SyntaxKind.ExclamationToken,
        ].includes(node.operator) && expression(node.operand, names)
      );
    if (ts.isArrayLiteralExpression(node))
      return node.elements.every((item) =>
        expression(ts.isSpreadElement(item) ? item.expression : item, names),
      );
    if (ts.isObjectLiteralExpression(node))
      return node.properties.every((item) =>
        ts.isPropertyAssignment(item)
          ? !ts.isComputedPropertyName(item.name) &&
            expression(item.initializer, names)
          : ts.isShorthandPropertyAssignment(item)
            ? names.has(item.name.text) && !item.objectAssignmentInitializer
            : ts.isSpreadAssignment(item) && expression(item.expression, names),
      );
    if (ts.isTemplateExpression(node))
      return node.templateSpans.every((span) =>
        expression(span.expression, names),
      );
    if (ts.isBinaryExpression(node))
      return (
        node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
        expression(node.left, names) &&
        expression(node.right, names)
      );
    return false;
  };
  const variable = (node: ts.Node, names: Set<string>): boolean => {
    // AwaitUsing shares the Const bit. Compare the complete declaration kind,
    // preserving unrelated parser-context flags without accepting disposal.
    if (
      !ts.isVariableStatement(node) ||
      (node.declarationList.flags & ts.NodeFlags.BlockScoped) !==
        ts.NodeFlags.Const
    )
      return false;
    return node.declarationList.declarations.every((entry) => {
      if (
        !ts.isIdentifier(entry.name) ||
        !entry.initializer ||
        !expression(entry.initializer, names)
      )
        return false;
      // Ambient declarations emit no local value for later expressions to use.
      if (
        !tree.isDeclarationFile &&
        !node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword)
      )
        names.add(entry.name.text);
      return true;
    });
  };
  const names = new Set<string>();
  // Walk top-level declarations in order. Types are erased; value declarations
  // must pass the expression rules before their names become reusable.
  for (const node of tree.statements) {
    if (
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isEmptyStatement(node)
    )
      continue;
    if (
      tree.isDeclarationFile &&
      ((ts.isFunctionDeclaration(node) && !node.body) ||
        (ts.isVariableStatement(node) &&
          node.declarationList.declarations.every(
            (entry) => !entry.initializer,
          )))
    )
      continue;
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      if (
        clause?.isTypeOnly ||
        (clause &&
          !clause.name &&
          clause.namedBindings &&
          ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 &&
          clause.namedBindings.elements.every((binding) => binding.isTypeOnly))
      )
        continue;
    }
    if (
      ts.isExportDeclaration(node) &&
      (node.isTypeOnly ||
        (node.exportClause &&
          ts.isNamedExports(node.exportClause) &&
          node.exportClause.elements.length > 0 &&
          node.exportClause.elements.every((entry) => entry.isTypeOnly)) ||
        (!node.moduleSpecifier &&
          node.exportClause &&
          ts.isNamedExports(node.exportClause) &&
          node.exportClause.elements.every(
            (entry) =>
              entry.isTypeOnly ||
              names.has((entry.propertyName ?? entry.name).text),
          )))
    )
      continue;
    if (variable(node, names)) continue;
    if (
      ts.isExportAssignment(node) &&
      !node.isExportEquals &&
      expression(node.expression, names)
    )
      continue;
    const line =
      tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
    return `line ${line}: only data and erased types belong in documentation data modules; move runtime implementation to src or theme`;
  }
  return undefined;
}
