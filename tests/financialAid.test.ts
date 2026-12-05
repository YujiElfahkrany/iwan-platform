// Financial aid rules (lib/financialAid.ts): a complete application, the
// student's own documents only, and an admin decision that says how much.
import { describe, expect, it } from "vitest";
import {
  MAX_AID_DOC_BYTES,
  MAX_DOCS_PER_KIND,
  MIN_GOALS_LENGTH,
  aidDocKey,
  isOwnAidDocKey,
  safeFileName,
  validateAidApplication,
  validateAidDecision,
  validateUploadRequest,
} from "@/lib/financialAid";

const ME = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";

function doc(kind: "certificate" | "income", id: string, userId = ME) {
  return { kind, key: aidDocKey(userId, id, "application/pdf"), name: `${kind}.pdf`, contentType: "application/pdf", size: 1000 };
}

function application(overrides: Record<string, unknown> = {}) {
  return {
    country: "Egypt",
    city: "Giza",
    educationLevel: "university",
    institution: "Cairo University",
    previousStudy: "Two years of Quran memorisation at a local mosque.",
    goals: "x".repeat(MIN_GOALS_LENGTH),
    weeklyHours: 6,
    employmentStatus: "student",
    householdSize: 5,
    monthlyIncome: 4000,
    incomeCurrency: "egp",
    requestedAmount: 1500,
    isMinor: false,
    declaration: true,
    documents: [doc("certificate", "a1"), doc("income", "b2")],
    ...overrides,
  };
}

function errorOf(result: { ok: boolean; error?: string }): string | undefined {
  return result.ok ? undefined : result.error;
}

describe("validateAidApplication", () => {
  it("accepts a complete application and normalises the currency", () => {
    const result = validateAidApplication(application(), ME);
    expect(result.ok && result.value.incomeCurrency).toBe("EGP");
  });

  // A short "please help" tells the reviewer nothing about how serious the
  // student is; the minimum asks for a few real sentences.
  it("rejects goals shorter than the minimum", () => {
    expect(errorOf(validateAidApplication(application({ goals: "x".repeat(MIN_GOALS_LENGTH - 1) }), ME))).toMatch(/goals/);
  });

  it("requires a study certificate and a proof of income", () => {
    expect(errorOf(validateAidApplication(application({ documents: [doc("income", "b2")] }), ME))).toMatch(/certificate/);
    expect(errorOf(validateAidApplication(application({ documents: [doc("certificate", "a1")] }), ME))).toMatch(/income/);
  });

  it("caps the files of each kind", () => {
    const many = Array.from({ length: MAX_DOCS_PER_KIND + 1 }, (_, i) => doc("certificate", `c${i}`));
    expect(errorOf(validateAidApplication(application({ documents: [...many, doc("income", "b2")] }), ME))).toMatch(/at most/);
  });

  // Attaching another student's key would let one applicant read someone
  // else's income papers through the admin view.
  it("refuses documents from another student's folder", () => {
    const documents = [doc("certificate", "a1", OTHER), doc("income", "b2")];
    expect(errorOf(validateAidApplication(application({ documents }), ME))).toBe("Unknown document");
  });

  it("refuses the same file attached twice", () => {
    const documents = [doc("certificate", "a1"), doc("income", "a1")];
    expect(errorOf(validateAidApplication(application({ documents }), ME))).toMatch(/twice/);
  });

  it("needs a guardian's agreement for a minor", () => {
    expect(errorOf(validateAidApplication(application({ isMinor: true }), ME))).toMatch(/guardian/);
    expect(validateAidApplication(application({ isMinor: true, guardianConsent: true }), ME).ok).toBe(true);
  });

  it("needs the declaration", () => {
    expect(errorOf(validateAidApplication(application({ declaration: false }), ME))).toMatch(/true/);
  });

  // No income is a real answer for the families aid is meant for.
  it("accepts a zero income but not a negative one", () => {
    expect(validateAidApplication(application({ monthlyIncome: 0 }), ME).ok).toBe(true);
    expect(validateAidApplication(application({ monthlyIncome: -1 }), ME).ok).toBe(false);
  });

  it("rejects a non-positive requested amount", () => {
    expect(validateAidApplication(application({ requestedAmount: 0 }), ME).ok).toBe(false);
  });
});

describe("validateUploadRequest", () => {
  it("accepts a PDF within the size limit", () => {
    expect(validateUploadRequest({ kind: "income", contentType: "application/pdf", size: MAX_AID_DOC_BYTES, name: "a.pdf" }).ok).toBe(true);
  });

  it("refuses other file types and oversize files", () => {
    expect(validateUploadRequest({ kind: "income", contentType: "text/html", size: 10, name: "a.html" }).ok).toBe(false);
    expect(validateUploadRequest({ kind: "income", contentType: "image/png", size: MAX_AID_DOC_BYTES + 1, name: "a.png" }).ok).toBe(false);
  });
});

describe("isOwnAidDocKey", () => {
  it("accepts keys made for the student", () => {
    expect(isOwnAidDocKey(ME, aidDocKey(ME, "abc-123", "image/jpeg"))).toBe(true);
  });

  it("refuses other folders and paths that climb out", () => {
    expect(isOwnAidDocKey(ME, aidDocKey(OTHER, "abc", "image/jpeg"))).toBe(false);
    expect(isOwnAidDocKey(ME, `financial-aid/${ME}/../${OTHER}/abc.pdf`)).toBe(false);
  });
});

describe("safeFileName", () => {
  // The name goes inside a download header between quotes.
  it("replaces quotes, slashes and line breaks but keeps Arabic letters", () => {
    expect(safeFileName('شهادة"\r\n/../a.pdf')).toBe("شهادة____.._a.pdf");
  });

  it("falls back when nothing is left", () => {
    expect(safeFileName("   ")).toBe("document");
  });
});

describe("validateAidDecision", () => {
  it("requires a positive credit to approve", () => {
    expect(validateAidDecision({ action: "approve", creditAmount: 0 }).ok).toBe(false);
    expect(validateAidDecision({ action: "approve", creditAmount: 500, note: " ok " })).toEqual({
      ok: true,
      value: { action: "approve", creditAmount: 500, note: "ok" },
    });
  });

  it("rejects without an amount", () => {
    expect(validateAidDecision({ action: "reject" })).toEqual({ ok: true, value: { action: "reject", note: "" } });
  });

  it("refuses an unknown action", () => {
    expect(validateAidDecision({ action: "maybe" }).ok).toBe(false);
  });
});
