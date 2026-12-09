import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test this workspace, not ignored release/QA worktrees nested underneath it.
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
