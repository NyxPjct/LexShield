const { cpSync, mkdirSync } = require("node:fs");
const { join } = require("node:path");
const web = join(__dirname, "../../web");
const target = join(__dirname, "../stage/web");
mkdirSync(target, { recursive: true });
cpSync(join(web, ".next/standalone"), target, { recursive: true, dereference: true });
cpSync(join(web, ".next/static"), join(target, ".next/static"), { recursive: true });
cpSync(join(web, "public"), join(target, "public"), { recursive: true });
