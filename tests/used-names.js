import { pythonLanguage } from '@codemirror/lang-python';

/** Імена функцій і властивостей (.index, .loc), які вживає код, крім створених у ньому самому. */
export function usedNames(code) {
  const called = new Set();
  const own = new Set();
  const text = (node) => code.slice(node.from, node.to);
  pythonLanguage.parser.parse(code).iterate({
    enter({ node }) {
      if (node.name === 'CallExpression') {
        const callee = node.firstChild;
        const name = callee.name === 'MemberExpression' ? callee.lastChild : callee;
        if (['VariableName', 'PropertyName'].includes(name.name)) called.add(text(name));
      } else if (node.name === 'MemberExpression' && node.lastChild.name === 'PropertyName') called.add(text(node.lastChild));
      else if (node.name === 'FunctionDefinition') own.add(text(node.getChild('VariableName')));
      else if (node.name === 'LambdaExpression' && node.parent.name === 'AssignStatement') own.add(text(node.parent.firstChild));
    },
  });
  return [...called].filter((name) => !own.has(name));
}
