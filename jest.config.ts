export default {
  preset: "ts-jest",
  testEnvironment: "node",
  transform: {
    "^.+\\.ts$": [
      "ts-jest",
      {
        tsconfig: {
          target: "ESNext",
          module: "ESNext",
          moduleResolution: "node",
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          strict: true,
          noEmit: true,
          isolatedModules: true,
          rootDir: ".",
          ignoreDeprecations: "6.0",
        },
      },
    ],
    "^.+\\.js$": [
      "ts-jest",
      {
        tsconfig: {
          target: "ES2022",
          module: "CommonJS",
          allowJs: true,
          esModuleInterop: true,
        },
      },
    ],
  },
  testPathIgnorePatterns: [
    "/node_modules/",
    "/scripts/__tests__/", // Run these with Node's test runner via test:scripts.
  ],
  transformIgnorePatterns: [
    "/node_modules/(?!(franc|iso-639-3|trigram-utils|n-gram|collapse-white-space)/)",
  ],
}
