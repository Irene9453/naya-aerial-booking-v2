const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = process.env.NAYA_TEST_SOURCE_ROOT || path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("四平C教室 is available in shared classroom options", () => {
  const locations = read("lib/classLocations.ts");
  assert.match(locations, /"四平C教室":\s*\{/);
  assert.match(locations, /export const CLASS_LOCATION_OPTIONS = Object\.keys\(CLASS_LOCATIONS\)/);
});

test("create and edit classroom menus use shared classroom options", () => {
  for (const component of ["components/AdminCreateClass.tsx", "components/AdminEditClassLocation.tsx"]) {
    const source = read(component);
    assert.match(source, /import \{ CLASS_LOCATION_OPTIONS \} from "@\/lib\/classLocations"/);
    assert.match(source, /CLASS_LOCATION_OPTIONS\.map\(/);
  }
});

test("new classroom does not reuse an unconfirmed address", () => {
  const locations = read("lib/classLocations.ts");
  assert.match(locations, /"四平C教室":\s*\{[^}]*address:\s*""/);
});
