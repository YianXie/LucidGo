/** Unit tests for the plain TypeScript in src/utils (no DOM, no components). */
export default {
    testEnvironment: "node",
    roots: ["<rootDir>/src"],
    moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
    transform: { "\\.tsx?$": "<rootDir>/jest.transform.cjs" },
};
