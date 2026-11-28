import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";
import * as tailwind from "prettier-plugin-tailwindcss";
import ts from "typescript";

import * as stylesPlugin from "./prettier-styles.mjs";

const options = {
  parser: "typescript",
  plugins: [stylesPlugin, tailwind],
  tailwindStylesheet: fileURLToPath(
    new URL("./test-fixtures/tailwind.css", import.meta.url),
  ),
  tailwindFunctions: ["styles"],
  printWidth: 80,
  semi: false,
};

test("loads the public package export", async () => {
  const plugin = await import("@otlyn/prettier-styles");
  assert.equal(plugin.printers, stylesPlugin.printers);
});

test("compacts rules without the Tailwind plugin", async () => {
  const source = `const example = styles([
  {
    className: "text-white p-4 flex",
    variant: "a-long-variant-name-for-the-compact-example",
  },
])
`;
  const settings = {
    parser: "typescript",
    plugins: [stylesPlugin],
    semi: false,
  };
  const output = await format(source, settings);
  assert.ok(
    output.includes(
      '  { className: "text-white p-4 flex", variant: "a-long-variant-name-for-the-compact-example" },',
    ),
  );
  assert.equal(await format(output, settings), output);
});

test("compacts styles rules automatically and still sorts classes", async () => {
  const source = `const compact = styles([
  {
    className: "text-white p-4 flex",
    variant: "a-long-variant-name-for-the-compact-example",
  },
  { className: "text-white p-4 flex", variant: "alternate" },
])
const normal = other([
  {
    className: "text-white p-4 flex",
    variant: "a-long-variant-name-for-the-compact-example",
  },
])
`;
  const output = await format(source, options);
  assert.ok(
    output.includes(
      '  { className: "flex p-4 text-white", variant: "a-long-variant-name-for-the-compact-example" },',
    ),
  );
  assert.ok(output.includes('    className: "text-white p-4 flex",'));
  assert.ok(!output.includes("prettier-ignore"));
  assert.equal(await format(output, options), output);
});

test("preserves required comment breaks inside compact rules", async () => {
  const source = `const example = styles([
  {
    className: "text-white p-4 flex", // Keep this explanation.
    variant: "default",
  },
])
`;
  const output = await format(source, options);
  assert.ok(
    output.includes(
      'className: "flex p-4 text-white", // Keep this explanation.\n',
    ),
  );
  assert.ok(output.includes('    variant: "default",'));
  assert.equal(await format(output, options), output);
});

for (const parser of ["typescript", "babel", "babel-ts"]) {
  test(`preserves comments and nested/exported declarations with ${parser}`, async () => {
    const source = `// An unrelated comment.
export const example = styles([
  // Keep this rule.
  { className: "text-white p-4 flex", variant: "default" },
  { className: "p-2 block", variant: "other" },
])
function nested() {
  const another = styles([
    { className: "text-white p-4 flex", size: "default" },
    { className: "p-2 block", size: "sm" },
  ])
  return <button className="text-white p-4 flex">Example</button>
}
`;
    const settings = { ...options, parser };
    const output = await format(source, settings);
    assert.equal(output.match(/Keep this rule/g).length, 1);
    assert.equal(output.match(/An unrelated comment/g).length, 1);
    assert.ok(output.includes('    { className: "flex p-4 text-white",'));
    assert.ok(output.includes('<button className="flex p-4 text-white">'));
    assert.equal(await format(output, settings), output);
  });
}

test("leaves unrelated code, strings, and prettier-ignore behavior alone", async () => {
  const source = `const text = "styles([])"
// prettier-ignore
const ignored = styles([{className:"text-white p-4 flex"}])
/* An ordinary block comment. */
const normal = other([
  { className: "text-white p-4 flex", variant: "a-long-variant-name-for-the-compact-example" },
])
`;
  const withPlugin = await format(source, options);
  const withoutPlugin = await format(source, {
    ...options,
    plugins: [tailwind],
  });
  assert.equal(withPlugin, withoutPlugin);
});

test("keeps very long string rules on one line without width configuration", async () => {
  const longVariant = "x".repeat(20000);
  const source = `const example = styles([
  { className: "text-white p-4 flex", variant: "${longVariant}" },
  { className: "p-2 block", variant: "other" },
])
`;
  const output = await format(source, options);
  const rows = output.split("\n").filter((line) => line.includes("className:"));
  assert.equal(rows.length, 2);
  assert.ok(rows.every((line) => /^  \{.*\},?$/.test(line)));
  assert.ok(
    rows[0].includes(
      `{ className: "flex p-4 text-white", variant: "${longVariant}" }`,
    ),
  );
  assert.equal(await format(output, options), output);
});

test("formats rules with a project config without changing values", async () => {
  const filepath = fileURLToPath(
    new URL("./test-fixtures/example.tsx", import.meta.url),
  );
  const source = `const example = styles([
  { variant: "compact", className: "text-white p-4 flex" },
  { variant: "default", className: "p-2 block" },
])
`;
  const config = await resolveConfig(filepath);
  assert.deepEqual(config?.plugins, [
    "@otlyn/prettier-styles",
    "prettier-plugin-tailwindcss",
  ]);
  const settings = { ...config, filepath };
  const output = await format(source, settings);
  const rows = output.split("\n").filter((line) => line.includes("className:"));
  assert.equal(rows.length, 2);
  assert.ok(rows.every((line) => /^  \{.*\},?$/.test(line)));
  assert.ok(rows[0].includes('className: "flex p-4 text-white"'));
  assert.equal(await format(output, settings), output);

  function ruleValues(text) {
    const file = ts.createSourceFile(
      filepath,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const declaration = file.statements.find(ts.isVariableStatement);
    const rules =
      declaration.declarationList.declarations[0].initializer.arguments[0];
    return rules.elements.map((rule) =>
      rule.properties.map((property) => {
        const name = property.name.getText(file);
        const value = property.initializer;
        return [
          name,
          name === "className"
            ? value.text.split(/\s+/).sort()
            : value.getText(file),
        ];
      }),
    );
  }

  assert.deepEqual(ruleValues(output), ruleValues(source));
});

for (const parser of ["typescript", "babel", "babel-ts"]) {
  test(`preserves normal array rule formatting with ${parser}`, async () => {
    const source = `const example = styles([
  {
    variant: "expanded",
    className: [
      "text-white p-4 flex items-center justify-center gap-2",
      "hover:text-black hover:p-6 hover:flex hover:items-start hover:gap-4",
    ],
  },
])
`;
    const settings = { ...options, parser };
    const output = await format(source, settings);
    assert.equal(
      output,
      await format(source, { ...settings, plugins: [tailwind] }),
    );
    assert.equal(await format(output, settings), output);
  });

  test(`supports mixed string and array rules with ${parser}`, async () => {
    const source = `const example = styles([
  {
    variant: "compact",
    className: "text-white p-4 flex",
  },
  {
    variant: "expanded",
    className: [
      "text-white p-4 flex items-center justify-center gap-2",
      // Keep this array explanation.
      "hover:text-black hover:p-6 hover:flex hover:items-start hover:gap-4",
    ],
  },
])
`;
    const settings = { ...options, parser };
    const output = await format(source, settings);
    assert.ok(
      output.includes(
        '  { variant: "compact", className: "flex p-4 text-white" },',
      ),
    );
    assert.ok(output.includes('    variant: "expanded",\n    className: [\n'));
    assert.equal(output.match(/Keep this array explanation/g).length, 1);
    assert.equal(await format(output, settings), output);
  });
}

test("preserves normal formatting for standalone rule arrays", async () => {
  const source = `const rules = [
  {
    variant: "a-long-variant-name-for-the-compact-example",
    className: "text-white p-4 flex",
  },
]
`;
  const output = await format(source, options);
  assert.equal(
    output,
    await format(source, { ...options, plugins: [tailwind] }),
  );
  assert.equal(await format(output, options), output);
});

for (const parser of ["typescript", "babel", "babel-ts"]) {
  test(`keeps scoped string rules with selector arrays on one line with ${parser}`, async () => {
    const source = `const buttonStyles = styles([
  { variant: ["primary", "secondary"], className: "text-white p-4 flex" },
])
`;
    const settings = { ...options, parser };
    const output = await format(source, settings);

    assert.ok(
      output.includes(
        '{ variant: ["primary", "secondary"], className: "flex p-4 text-white" }',
      ),
    );
    assert.equal(
      output.split("\n").filter((line) => line.includes("className:")).length,
      1,
    );
    assert.equal(await format(output, settings), output);
  });
}
