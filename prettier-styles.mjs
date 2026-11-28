import { doc, format } from "prettier"
import { printers as estreePrinters } from "prettier/plugins/estree"

const isComment = (node) =>
  ["Line", "Block", "CommentLine", "CommentBlock"].includes(node.type)

const isCompactRule = (path) => {
  const node = path.node
  if (
    node.type !== "ObjectExpression" ||
    !node.properties.some(
      (property) =>
        !property.computed &&
        (property.key?.name ?? property.key?.value) === "className" &&
        ["StringLiteral", "Literal"].includes(property.value?.type) &&
        typeof property.value.value === "string"
    )
  ) {
    return false
  }

  const array = path.getParentNode()
  const call = path.getParentNode(1)
  return (
    array?.type === "ArrayExpression" &&
    call?.type === "CallExpression" &&
    call.callee.type === "Identifier" &&
    call.callee.name === "styles" &&
    call.arguments[0] === array
  )
}

const collectComments = (node, visited = new Set()) => {
  if (!node || typeof node !== "object" || visited.has(node)) return []
  visited.add(node)

  return isComment(node)
    ? [node]
    : Object.values(node).flatMap((value) => collectComments(value, visited))
}

const compactOptions = (options) => ({
  ...options,
  plugins: options.plugins.filter(
    (plugin) => plugin.printers?.estree?.embed !== embed
  ),
  printWidth: Infinity,
  objectWrap: "collapse",
  semi: false,
  rangeStart: 0,
  rangeEnd: Infinity,
  cursorOffset: -1,
  endOfLine: "lf",
})

const toDocument = (formatted) =>
  doc.builders.join(doc.builders.hardline, formatted.trimEnd().split("\n"))

const formatRule = async (node, options) => {
  const start = options.locStart(node)
  const end = options.locEnd(node)
  const formatted = await format(
    `styles(${options.originalText.slice(start, end)})`,
    compactOptions(options)
  )

  collectComments(node)
    .filter(
      (comment) =>
        options.locStart(comment) >= start && options.locEnd(comment) <= end
    )
    .forEach((comment) => {
      comment.printed = true
    })

  return toDocument(formatted.trimEnd().slice("styles(".length, -1))
}

const embed = (path, options) =>
  isCompactRule(path)
    ? () => formatRule(path.node, options)
    : estreePrinters.estree.embed?.(path, options)

export const printers = {
  estree: { ...estreePrinters.estree, embed },
}
