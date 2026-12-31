import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config.ts";

// The tests that need a database.
const config = mergeConfig(base, defineConfig({}));
config.test = { ...config.test, include: ["{app,lib,scripts}/**/*.db.test.ts"], exclude: [] };

export default config;
