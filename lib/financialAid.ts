// Financial aid applications: what a complete application looks like, where
// its documents live, and what an admin's decision must carry. No database or
// storage calls here.
import { isRecord, type Validation } from "@/lib/exams";

export const EDUCATION_LEVELS = ["school", "high_school", "university", "postgraduate", "other"] as const;
export const EMPLOYMENT_STATUSES = ["student", "employed", "self_employed", "unemployed", "other"] as const;
/** Certificates of earlier study, and proof of the household's low income. */
export const AID_DOC_KINDS = ["certificate", "income"] as const;
export type AidDocKind = (typeof AID_DOC_KINDS)[number];

/** File types an admin can open in any browser; the extension stored with each. */
export const AID_CONTENT_TYPES: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};
/** A phone photo or a scanned page fits; ten such files stay far from the bucket's limit. */
export const MAX_AID_DOC_BYTES = 5 * 1024 * 1024;
export const MAX_DOCS_PER_KIND = 3;
/** How long a signed upload or download link works. */
export const AID_LINK_TTL_S = 10 * 60;
/** Every document sits under this prefix, which a storage rule expires. */
export const AID_DOC_PREFIX = "financial-aid/";

export const MIN_GOALS_LENGTH = 100;
export const MIN_PREVIOUS_STUDY_LENGTH = 20;
export const MAX_TEXT_LENGTH = 2000;
export const MAX_SHORT_TEXT_LENGTH = 120;
export const MAX_FILE_NAME_LENGTH = 120;
export const MAX_REQUESTED_AMOUNT = 1_000_000;
export const MAX_WEEKLY_HOURS = 40;
export const MAX_HOUSEHOLD_SIZE = 30;
export const MAX_DECISION_NOTE_LENGTH = 1000;

export interface AidDocument {
  kind: AidDocKind;
  key: string;
  name: string;
  contentType: string;
  size: number;
}

export interface NewAidApplication {
  country: string;
  city: string;
  educationLevel: (typeof EDUCATION_LEVELS)[number];
  institution: string;
  previousStudy: string;
  goals: string;
  weeklyHours: number;
  employmentStatus: (typeof EMPLOYMENT_STATUSES)[number];
  householdSize: number;
  monthlyIncome: number;
  incomeCurrency: string;
  /** Pounds the student asks to be credited. */
  requestedAmount: number;
  isMinor: boolean;
  documents: AidDocument[];
}

export type AidDecision =
  | { action: "approve"; creditAmount: number; note: string }
  | { action: "reject"; note: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

function text(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

function isWhole(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function oneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

/** Where one document is stored: under the student's own folder, so a key
 *  sent back with the application can be checked against its sender. */
export function aidDocKey(userId: string, fileId: string, contentType: string): string {
  return `${AID_DOC_PREFIX}${userId}/${fileId}.${AID_CONTENT_TYPES[contentType]}`;
}

/** Whether `key` is a document this student uploaded (and not another
 *  student's, or a path that climbs out of the folder). */
export function isOwnAidDocKey(userId: string, key: string): boolean {
  const folder = `${AID_DOC_PREFIX}${userId}/`;
  return key.startsWith(folder) && /^[A-Za-z0-9-]+\.(pdf|jpg|png)$/.test(key.slice(folder.length));
}

/** A file name safe to put inside a download header: no quotes, slashes or
 *  line breaks that could end the header early or name another folder. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^\p{L}\p{N} ._()-]/gu, "_").trim().slice(0, MAX_FILE_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : "document";
}

function validateFileFacts(raw: Record<string, unknown>): Validation<Omit<AidDocument, "key">> {
  if (!oneOf(AID_DOC_KINDS, raw.kind)) return fail("Unknown document kind");
  if (typeof raw.contentType !== "string" || !(raw.contentType in AID_CONTENT_TYPES)) {
    return fail("Documents must be PDF, JPEG or PNG files");
  }
  if (!isWhole(raw.size, 1, MAX_AID_DOC_BYTES)) {
    return fail(`Each document must be at most ${MAX_AID_DOC_BYTES / (1024 * 1024)} MB`);
  }
  const name = safeFileName(text(raw.name));
  return { ok: true, value: { kind: raw.kind, contentType: raw.contentType, size: raw.size, name } };
}

/** Checks a request for an upload link: which kind of document, its type and size. */
export function validateUploadRequest(raw: unknown): Validation<Omit<AidDocument, "key">> {
  if (!isRecord(raw)) return fail("Malformed upload request");
  return validateFileFacts(raw);
}

function validateDocuments(raw: unknown, userId: string): Validation<AidDocument[]> {
  if (!Array.isArray(raw)) return fail("Documents are missing");
  const documents: AidDocument[] = [];
  for (const item of raw) {
    if (!isRecord(item)) return fail("Malformed document");
    const facts = validateFileFacts(item);
    if (!facts.ok) return facts;
    if (typeof item.key !== "string" || !isOwnAidDocKey(userId, item.key)) return fail("Unknown document");
    if (documents.some((d) => d.key === item.key)) return fail("The same document was attached twice");
    documents.push({ ...facts.value, key: item.key });
  }
  for (const kind of AID_DOC_KINDS) {
    const count = documents.filter((d) => d.kind === kind).length;
    const what = kind === "certificate" ? "study certificate" : "proof of income";
    if (count === 0) return fail(`Attach at least one ${what}`);
    if (count > MAX_DOCS_PER_KIND) return fail(`Attach at most ${MAX_DOCS_PER_KIND} files of each kind`);
  }
  return { ok: true, value: documents };
}

/**
 * Checks a whole application. The declaration that everything is true is
 * required, and so is a guardian's agreement when the applicant is under 18;
 * neither is stored beyond the application existing.
 */
export function validateAidApplication(raw: unknown, userId: string): Validation<NewAidApplication> {
  if (!isRecord(raw)) return fail("Malformed application");

  const country = text(raw.country);
  if (country.length < 2 || country.length > MAX_SHORT_TEXT_LENGTH) return fail("Enter your country");
  const city = text(raw.city);
  const institution = text(raw.institution);
  if (city.length > MAX_SHORT_TEXT_LENGTH || institution.length > MAX_SHORT_TEXT_LENGTH) {
    return fail(`City and school can be at most ${MAX_SHORT_TEXT_LENGTH} characters`);
  }
  if (!oneOf(EDUCATION_LEVELS, raw.educationLevel)) return fail("Choose your education level");
  if (!oneOf(EMPLOYMENT_STATUSES, raw.employmentStatus)) return fail("Choose your current situation");

  const previousStudy = text(raw.previousStudy);
  if (previousStudy.length < MIN_PREVIOUS_STUDY_LENGTH || previousStudy.length > MAX_TEXT_LENGTH) {
    return fail(`Describe your earlier study in ${MIN_PREVIOUS_STUDY_LENGTH} to ${MAX_TEXT_LENGTH} characters`);
  }
  const goals = text(raw.goals);
  if (goals.length < MIN_GOALS_LENGTH || goals.length > MAX_TEXT_LENGTH) {
    return fail(`Describe your goals in ${MIN_GOALS_LENGTH} to ${MAX_TEXT_LENGTH} characters`);
  }

  if (!isWhole(raw.weeklyHours, 1, MAX_WEEKLY_HOURS)) return fail(`Weekly hours must be 1 to ${MAX_WEEKLY_HOURS}`);
  if (!isWhole(raw.householdSize, 1, MAX_HOUSEHOLD_SIZE)) return fail(`Household size must be 1 to ${MAX_HOUSEHOLD_SIZE}`);
  const monthlyIncome = raw.monthlyIncome;
  if (typeof monthlyIncome !== "number" || !Number.isFinite(monthlyIncome) || monthlyIncome < 0) {
    return fail("Enter the household's monthly income");
  }
  const incomeCurrency = text(raw.incomeCurrency).toUpperCase();
  if (!/^[A-Z]{3}$/.test(incomeCurrency)) return fail("Choose the income currency");
  const requestedAmount = raw.requestedAmount;
  if (typeof requestedAmount !== "number" || !Number.isFinite(requestedAmount) || requestedAmount <= 0 || requestedAmount > MAX_REQUESTED_AMOUNT) {
    return fail("Enter the amount you ask for");
  }

  const isMinor = raw.isMinor === true;
  if (isMinor && raw.guardianConsent !== true) return fail("A parent or guardian must agree to this application");
  if (raw.declaration !== true) return fail("Confirm that the information is true");

  const documents = validateDocuments(raw.documents, userId);
  if (!documents.ok) return documents;

  return {
    ok: true,
    value: {
      country,
      city,
      educationLevel: raw.educationLevel,
      institution,
      previousStudy,
      goals,
      weeklyHours: raw.weeklyHours,
      employmentStatus: raw.employmentStatus,
      householdSize: raw.householdSize,
      monthlyIncome,
      incomeCurrency,
      requestedAmount,
      isMinor,
      documents: documents.value,
    },
  };
}

/** Checks an admin's decision: an approval names the pounds to credit; a
 *  rejection may explain itself. */
export function validateAidDecision(raw: unknown): Validation<AidDecision> {
  if (!isRecord(raw)) return fail("Malformed decision");
  const note = text(raw.note);
  if (note.length > MAX_DECISION_NOTE_LENGTH) return fail(`The note can be at most ${MAX_DECISION_NOTE_LENGTH} characters`);
  if (raw.action === "reject") return { ok: true, value: { action: "reject", note } };
  if (raw.action !== "approve") return fail("Unknown decision");
  const creditAmount = raw.creditAmount;
  if (typeof creditAmount !== "number" || !Number.isFinite(creditAmount) || creditAmount <= 0 || creditAmount > MAX_REQUESTED_AMOUNT) {
    return fail("Enter the amount to credit");
  }
  return { ok: true, value: { action: "approve", creditAmount, note } };
}
