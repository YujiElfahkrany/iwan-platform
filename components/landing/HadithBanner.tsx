import Image from "next/image";

export function HadithBanner() {
  return (
    <section className="border-y border-rule bg-ground-3 py-[62px] text-center">
      <div className="mx-auto max-w-[1220px] px-6">
        <p className="font-naskh text-[1.06rem] text-ink-soft" dir="rtl">
          قال النبيُّ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ:
        </p>
        <Image
          src="/hadith.png"
          alt="من يرد الله به خيراً يفقهه في الدين"
          width={900}
          height={164}
          className="mx-auto my-5 h-auto w-full max-w-[820px] object-contain mix-blend-multiply"
          unoptimized
        />
        <p className="font-naskh text-[1.06rem] text-ink-soft" dir="rtl">
          صَدَقَ رَسُولُ اللَّهِ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ
        </p>
      </div>
    </section>
  );
}
