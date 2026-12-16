// ==============================================================================
// UratexHub — ESLint Flat Configuration
// Ignores generated build outputs, installed packages, and local SQLite files.
// ==============================================================================

export default [
  {
    ignores: [
      'dist/**/*',         // Vite production bundle output
      'node_modules/**/*', // Third-party npm packages
      'data/**/*',         // Local SQLite database directory (dev only)
    ],
  },
];
