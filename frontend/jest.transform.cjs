// Compiles TypeScript for Jest with the project's own compiler. It doesn't
// type-check: `npm run typecheck` does that.
const ts = require("typescript");

module.exports = {
    process: (source, fileName) => ({
        code: ts.transpileModule(source, {
            fileName,
            compilerOptions: {
                module: ts.ModuleKind.CommonJS,
                target: ts.ScriptTarget.ES2022,
                jsx: ts.JsxEmit.ReactJSX,
                esModuleInterop: true,
                inlineSourceMap: true,
            },
        }).outputText,
    }),
};
