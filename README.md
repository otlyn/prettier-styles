# @otlyn/prettier-styles

A Prettier plugin for `@otlyn/styles` that keeps each rule with a string-valued
`className` on one line.

## Installation

Requires Node.js 20.9 or later and Prettier 3.9.9 or a compatible later 3.x release.

```sh
npm install --save-dev prettier @otlyn/prettier-styles
```

Add `"@otlyn/prettier-styles"` to the `plugins` array in your Prettier
configuration, then run Prettier as usual.

## Tailwind CSS

If you use `prettier-plugin-tailwindcss`, list it last.

Adding `styles` to `tailwindFunctions` can reorder selector strings.

For editor support, see the [VS Code IntelliSense setup](https://github.com/otlyn/styles#tailwind-css-intellisense-in-vs-code).

## License

[MIT](./LICENSE) © Otlyn Black.
