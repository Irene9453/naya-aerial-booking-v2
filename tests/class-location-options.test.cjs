const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = process.env.NAYA_TEST_SOURCE_ROOT || path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("松江南京｜C教室 is available in shared classroom options", () => {
  const locations = read("lib/classLocations.ts");
  assert.match(locations, /"松江南京｜C教室":\s*\{/);
  assert.match(locations, /export const CLASS_LOCATION_OPTIONS = Object\.keys\(CLASS_LOCATIONS\)/);
});

test("create and edit classroom menus both offer 松江南京｜C教室", () => {
  const create = read("components/AdminCreateClass.tsx");
  const edit = read("components/AdminEditClassLocation.tsx");
  assert.match(create, /<option value="松江南京｜C教室">松江南京｜C教室<\/option>/);
  assert.match(edit, /"松江南京｜C教室"/);
});

test("松江南京｜C教室 uses the confirmed 四平街93號B1 address and shares the existing map-link helper", () => {
  const locations = read("lib/classLocations.ts");
  assert.match(locations, /"松江南京｜C教室":\s*\{[^}]*address:\s*"10491 臺北市中山區四平街93號B1"/);
  assert.match(locations, /getClassLocationMapsUrl\(location: string\)/);
});
\n
test("legacy classroom identifier is normalized for address and display", () => {
  const locations = read("lib/classLocations.ts");
  assert.match(locations, /location === "四平C教室" \? "松江南京｜C教室"/);
  assert.match(locations, /location = getClassLocationLabel\(location\)/);
});
