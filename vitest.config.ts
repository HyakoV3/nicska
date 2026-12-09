import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// Testes automatizados da lógica do app (módulos em src/lib, sem tela). Rodar: npm test
// O teste de ponta a ponta do timer, que usa um Chrome de verdade, fica à parte: npm run test:e2e
// O plugin do Svelte deixa os testes renderizarem componentes no servidor (svelte/server), para prender a marcação gerada (ex.: tests/graficos.test.ts).
export default defineConfig({
  plugins: [svelte()],
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
