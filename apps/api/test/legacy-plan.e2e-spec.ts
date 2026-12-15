import { buildPlan, methodOf } from "../scripts/legacy-import/plan";
import type { LegacyRow } from "../scripts/legacy-import/parse";

const row = (o: Partial<LegacyRow>): LegacyRow => ({
  sr: "1", machineId: "", memberNo: "1", registerId: "MBR00001", packageName: "1 MONTH (NEW)", name: "TEST ONE", gender: "Male", email: "a@example.com",
  mobile: "9000000001", birthday: "1990-01-01", joining: "2024-01-01", expire: "2024-01-31", packageAmount: "3500", received: "3500.00", paidBy: "googlepay",
  remark: "", receiptDate: "2024-01-01", ...o,
});

describe("legacy import plan", () => {
  it("maps a normal row", () => {
    const p = buildPlan([row({})]);
    expect(p.members).toHaveLength(1);
    expect(p.members[0].subs[0]).toMatchObject({ priceFinalPaise: 350000, paidPaise: 350000, method: "upi" });
    expect(p.packages[0]).toMatchObject({ name: "1 MONTH (NEW)", durationDays: 31 });
  });
  it("skips exact duplicates and blank ids, and repairs junk dates", () => {
    const p = buildPlan([row({}), row({ sr: "2" }), row({ sr: "3", registerId: "" }), row({ sr: "4", joining: "1970-01-01", expire: "1970-01-31" })]);
    expect(p.issues.map((i) => i.reason).sort()).toEqual(["exact_duplicate_row", "no_member_id"]);
    expect(p.members[0].subs).toHaveLength(2);
  });
  it("merges the same person registered twice, gives a different person on the same phone a placeholder phone", () => {
    const p = buildPlan([row({}), row({ sr: "2", registerId: "MBR00002", joining: "2024-03-01", expire: "2024-03-31" }), row({ sr: "3", registerId: "MBR00003", name: "OTHER" })]);
    expect(p.members).toHaveLength(2);
    expect(p.members[0].subs).toHaveLength(2);
    expect(p.issues).toHaveLength(0);
    expect(p.members[1].phone).toBe("0000000003");
  });
  it("repairs a bad end date from the package's usual length", () => {
    const p = buildPlan([row({}), row({ sr: "2", registerId: "MBR00002", mobile: "9000000002", joining: "2024-05-01", expire: "2024-04-30", receiptDate: "2024-05-01" })]);
    expect(p.issues).toHaveLength(0);
    expect(p.members[1].subs[0]).toMatchObject({ start: "2024-05-01", end: "2024-05-31" });
  });
  it("keeps an email on one member only", () => {
    const p = buildPlan([row({}), row({ sr: "2", registerId: "MBR00002", mobile: "9000000002" })]);
    expect(p.members.map((m) => m.email)).toEqual(["a@example.com", null]);
  });
  it("treats an amount below the listed price as a discount, not a balance", () => {
    const s = buildPlan([row({ packageAmount: "3500", received: "3000" })]).members[0].subs[0];
    expect(s).toMatchObject({ priceOriginalPaise: 350000, priceFinalPaise: 300000, discounted: true });
  });
  it("maps payment methods", () => { expect(["Cash", "Credit Card", "Internet Banking", "paytm", ""].map(methodOf)).toEqual(["cash", "card", "bank", "upi", "other"]); });
});
