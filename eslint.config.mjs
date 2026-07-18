import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  { ignores: [".next/**", "node_modules/**", "data/**", "coverage/**", "site/**"] },
  ...nextVitals,
  ...nextTypescript,
];

export default eslintConfig;
