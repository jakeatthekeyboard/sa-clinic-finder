import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { govtRecord, GOVT_REGISTER_CHROME, GOVT_REGISTER_CSV_URL } from "../src/data/govt-register";

const DATA = join(__dirname, "../src/data");
const facilities = JSON.parse(readFileSync(join(DATA, "facilities.json"), "utf-8"));
const register = JSON.parse(readFileSync(join(DATA, "govt-register.json"), "utf-8"));

describe("govt-register cross-reference", () => {
  it("every linked facility exists", () => {
    const ids = new Set(facilities.map((f: any) => f.facility_id));
    const orphans = Object.keys(register.matches).filter((id) => !ids.has(id));
    expect(orphans).toEqual([]);
  });

  it("ids are DHIS2 uids (11 chars, letter first)", () => {
    const bad = Object.values(register.matches).filter((m: any) => !/^[A-Za-z][A-Za-z0-9]{10}$/.test(m.uid));
    expect(bad).toEqual([]);
  });

  it("links the public CSV and the per-record API on dd.dhmis.org", () => {
    expect(GOVT_REGISTER_CSV_URL).toBe("https://dd.dhmis.org/data-dictionary/nidsintegrated/api/orgunit-hierarchy/5.csv");
    const id = Object.keys(register.matches)[0];
    const r = govtRecord(id)!;
    expect(r.recordUrl).toContain(`/organisationUnits/${r.uid}.json?fields=`);
    expect(govtRecord("zaf_node_does_not_exist")).toBeNull();
  });

  it("every language carries every string, with no digits (numeric parity)", () => {
    const keys = Object.keys(GOVT_REGISTER_CHROME.en).sort();
    for (const lang of ["xh", "zu"] as const) {
      expect(Object.keys(GOVT_REGISTER_CHROME[lang]).sort()).toEqual(keys);
    }
    for (const lang of ["en", "xh", "zu"] as const) {
      for (const v of Object.values(GOVT_REGISTER_CHROME[lang])) expect(v).not.toMatch(/\d/);
    }
  });
});
