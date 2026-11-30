"use client";

import { rememberEmailToVerify } from "@/lib/pendingVerification";
import { useState, useRef, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StepProgress } from "@/components/auth/StepProgress";
import { Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import PhoneInput from "react-phone-number-input";
import { phoneInputLabels } from "@/lib/phoneLabels";
import "react-phone-number-input/style.css";
import type { E164Number } from "libphonenumber-js/core";
import { LANGUAGES, AGE_MIN, AGE_MAX } from "@/lib/constants";

const TIMEZONES = ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Paris", "Asia/Dubai", "Asia/Riyadh", "Asia/Cairo", "Asia/Karachi"];

const AVATARS: { name: string; url: string; gender: "male" | "female" }[] = [
  ...[
    "man-kufi", "man-kufi-light", "man-kufi-medium",
    "man-keffiyeh", "man-keffiyeh-light", "man-keffiyeh-medium", "man-keffiyeh-dark",
    "man-keffiyeh-blonde", "man-keffiyeh-blonde-light", "man-keffiyeh-blonde-medium", "man-keffiyeh-blonde-dark",
    "man-casual", "man-casual-light", "man-casual-medium", "man-casual-dark",
    "man-thobe", "man-thobe-light",
    "man-keffiyeh-grey", "man-keffiyeh-grey-light", "man-keffiyeh-grey-medium",
    "man-keffiyeh-gold", "man-keffiyeh-gold-light", "man-keffiyeh-gold-dark",
    "man-thobe-white", "man-thobe-white-medium",
    "man-beard-dark", "man-glasses-elder",
  ].map((name) => ({ name, url: `/avatars/${name}.png`, gender: "male" as const })),
  ...[
    "woman-hijab-blue", "woman-hijab-blue-light", "woman-hijab-blue-medium",
    "woman-hijab-dark",
    "woman-hijab-red", "woman-hijab-red-light", "woman-hijab-red-medium", "woman-hijab-red-dark",
    "woman-hijab-green", "woman-hijab-green-light", "woman-hijab-green-medium", "woman-hijab-green-dark",
    "woman-niqab-grey", "woman-niqab-grey-light", "woman-niqab-grey-medium", "woman-niqab-grey-dark",
    "woman-niqab-blue", "woman-niqab-blue-light", "woman-niqab-blue-medium", "woman-niqab-blue-dark",
    "woman-niqab-black",
  ].map((name) => ({ name, url: `/avatars/${name}.png`, gender: "female" as const })),
];

type FormData = {
  name: string;
  age: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  gender: "male" | "female";
  avatar: string;
  subjects: string[];
  learningLevel: string;
  learningHistory: string;
  goals: string;
  languages: string[];
  timezone: string;
};

export default function StudentRegisterPage() {
  const t = useTranslations("student_form");
  const ta = useTranslations("auth");
  const router = useRouter();
  const locale = useLocale();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const sliderRef = useRef<HTMLDivElement>(null);
  const subjectRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/subjects").then((r) => r.json()).then(setSubjects).catch(() => {});
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (subjectRef.current && !subjectRef.current.contains(e.target as Node)) {
        setSubjectOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function scrollSlider(dir: "left" | "right") {
    sliderRef.current?.scrollBy({ left: dir === "left" ? -200 : 200, behavior: "smooth" });
  }
  const [data, setData] = useState<FormData>({
    name: "",
    age: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    gender: "male",
    avatar: AVATARS[0].url,
    subjects: [],
    learningLevel: "beginner",
    learningHistory: "",
    goals: "",
    languages: [],
    timezone: "UTC",
  });

  function update(field: keyof FormData, value: FormData[keyof FormData] | null) {
    if (value === null) return;
    setData((d) => ({ ...d, [field]: value }));
  }

  const passwordRules = [
    { label: t("pw_min"), valid: data.password.length >= 8 },
    { label: t("pw_upper"), valid: /[A-Z]/.test(data.password) },
    { label: t("pw_number"), valid: /[0-9]/.test(data.password) },
  ];
  const passwordValid = passwordRules.every((r) => r.valid);
  const ageValid = Number(data.age) >= AGE_MIN && Number(data.age) <= AGE_MAX;

  async function submit() {
    setLoading(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          phone: data.phone,
          password: data.password,
          image: data.avatar,
          gender: data.gender,
          role: "student",
          profile: {
            age: Number(data.age),
            subjects: data.subjects,
            learningLevel: data.learningLevel,
            learningHistory: data.learningHistory,
            goals: data.goals,
            languages: data.languages,
            timezone: data.timezone,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Registration failed");
      }
      rememberEmailToVerify(data.email);
      router.push("/auth/verify-email");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  const stepTitles = [t("step1_title"), t("step2_title"), t("step3_title")];

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-lg shadow-2xl">
        <CardHeader>
          <Link href="/" className="flex items-center gap-1.5 mb-2 w-fit text-[#241e1a]/60 hover:text-[#7a2e3f] transition-colors text-sm">
            <ChevronLeft className={`h-4 w-4 ${locale === "ar" ? "rotate-180" : ""}`} />
            <Image src="/logo.png" alt="Iwan" width={44} height={44} unoptimized />
            <span>{ta("return_home")}</span>
          </Link>
          <CardTitle className="text-xl">{ta("student")}</CardTitle>
          <StepProgress current={step} total={3} titles={stepTitles} />
        </CardHeader>
        <CardContent>
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("avatar")} <span className="text-destructive">*</span></Label>
                <div className="flex rounded-lg overflow-hidden border border-border w-fit">
                  {(["male", "female"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        const first = AVATARS.find((a) => a.gender === g);
                        setData((d) => ({ ...d, gender: g, avatar: first?.url ?? d.avatar }));
                      }}
                      className={`px-4 py-1.5 text-sm font-medium transition-colors ${
                        data.gender === g
                          ? "bg-[#7a2e3f] text-white"
                          : "text-[#241e1a]/60 hover:bg-[#7a2e3f]/10"
                      }`}
                    >
                      {g === "male" ? t("male") : t("female")}
                    </button>
                  ))}
                </div>
                <div className="relative flex items-center gap-1">
                  <button type="button" onClick={() => scrollSlider("left")} className="shrink-0 p-1 rounded-full hover:bg-[#7a2e3f]/15 transition-colors text-[#241e1a]/60">
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div
                    ref={sliderRef}
                    className="flex gap-3 overflow-x-auto snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [scrollbar-width:none]"
                  >
                    {AVATARS.filter((av) => av.gender === data.gender).map((av) => (
                      <button
                        key={av.name}
                        type="button"
                        onClick={() => update("avatar", av.url)}
                        className={`snap-start shrink-0 rounded-full overflow-hidden border-2 transition-colors h-20 w-20 ${
                          data.avatar === av.url ? "border-[#7a2e3f]" : "border-transparent hover:border-[#7a2e3f]/50"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={av.url} alt={av.name} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={() => scrollSlider("right")} className="shrink-0 p-1 rounded-full hover:bg-[#7a2e3f]/15 transition-colors text-[#241e1a]/60">
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("name")} <span className="text-destructive">*</span></Label>
                <Input value={data.name} onChange={(e) => update("name", e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>{t("age")} <span className="text-destructive">*</span></Label>
                <Input type="number" min={AGE_MIN} max={AGE_MAX} value={data.age} onChange={(e) => update("age", e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>{t("email")} <span className="text-destructive">*</span></Label>
                <Input type="email" value={data.email} onChange={(e) => update("email", e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label>{t("phone")} <span className="text-destructive">*</span></Label>
                <PhoneInput
                  international
                  defaultCountry="EG"
                  labels={phoneInputLabels(locale)}
                  value={data.phone as E164Number}
                  onChange={(val) => update("phone", val ?? "")}
                  className="phone-input flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("password")} <span className="text-destructive">*</span></Label>
                <PasswordInput value={data.password} onChange={(e) => update("password", e.target.value)} required />
                {data.password && (
                  <ul className="space-y-0.5 mt-1">
                    {passwordRules.map((r) => (
                      <li key={r.label} className={`flex items-center gap-1.5 text-xs ${r.valid ? "text-green-600" : "text-[#241e1a]/40"}`}>
                        <span>{r.valid ? "✓" : "○"}</span>
                        {r.label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("confirm_password")} <span className="text-destructive">*</span></Label>
                <PasswordInput value={data.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} required />
                {data.confirmPassword && data.password !== data.confirmPassword && (
                  <p className="text-xs text-destructive">{t("password_mismatch")}</p>
                )}
              </div>
              <Button
                className="w-full mt-2"
                onClick={() => setStep(2)}
                disabled={!data.name || !ageValid || !data.email || !data.phone || !passwordValid || !data.confirmPassword || data.password !== data.confirmPassword}
              >
                {ta("next")}
              </Button>
              <p className="text-xs text-center text-[#241e1a]/40 leading-relaxed">
                {t("data_notice")}
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-2" ref={subjectRef}>
                <Label>{t("subjects")}</Label>
                <button
                  type="button"
                  onClick={() => setSubjectOpen((v) => !v)}
                  className="flex h-9 w-full items-center justify-between rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs text-start"
                >
                  <span className={data.subjects.length ? "text-foreground" : "text-muted-foreground"}>
                    {data.subjects.length ? data.subjects.join("، ") : t("subjects_placeholder")}
                  </span>
                  <span className="text-muted-foreground">▾</span>
                </button>
                {subjectOpen && (
                  <div className="rounded-md border border-input bg-card shadow-md max-h-52 overflow-y-auto z-50">
                    {subjects.map((s) => {
                      const selected = data.subjects.includes(s);
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => update("subjects", selected ? data.subjects.filter((x) => x !== s) : [...data.subjects, s])}
                          className={`flex w-full items-center gap-2 px-3 py-2 text-sm text-start hover:bg-[#7a2e3f]/10 transition-colors ${selected ? "text-[#7a2e3f] font-medium" : ""}`}
                        >
                          <span className="w-4 text-center">{selected ? "✓" : ""}</span>
                          {s}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("level")}</Label>
                <Select value={data.learningLevel} onValueChange={(v) => update("learningLevel", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("level")}>
                      {data.learningLevel === "beginner" ? t("beginner") : data.learningLevel === "intermediate" ? t("intermediate") : t("advanced")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="beginner">{t("beginner")}</SelectItem>
                    <SelectItem value="intermediate">{t("intermediate")}</SelectItem>
                    <SelectItem value="advanced">{t("advanced")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("history")}</Label>
                <Textarea placeholder={t("history_placeholder")} value={data.learningHistory} onChange={(e) => update("learningHistory", e.target.value)} rows={3} />
              </div>
              <div className="space-y-2">
                <Label>{t("goals")}</Label>
                <Textarea placeholder={t("goals_placeholder")} value={data.goals} onChange={(e) => update("goals", e.target.value)} rows={3} />
              </div>
              <div className="flex gap-3 mt-2">
                <Button variant="outline" onClick={() => setStep(1)} className="flex-1">{ta("back")}</Button>
                <Button onClick={() => setStep(3)} className="flex-1">{ta("next")}</Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("languages")}</Label>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() =>
                        update(
                          "languages",
                          data.languages.includes(lang)
                            ? data.languages.filter((l) => l !== lang)
                            : [...data.languages, lang]
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                        data.languages.includes(lang)
                          ? "bg-primary text-white border-primary"
                          : "border-border hover:border-primary"
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("timezone")}</Label>
                <Select value={data.timezone} onValueChange={(v) => update("timezone", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIMEZONES.map((tz) => <SelectItem key={tz} value={tz}>{tz}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-3 mt-2">
                <Button variant="outline" onClick={() => setStep(2)} className="flex-1">{ta("back")}</Button>
                <Button onClick={submit} className="flex-1" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin me-2" />}
                  {ta("submit")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
