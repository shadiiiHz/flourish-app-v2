"use client";

import { useState } from "react";

/**
 * Temporary "system trouble" screen shown in place of the admin dashboard.
 * Purely visual — it does not call any API.
 */
export default function SystemErrorNotice() {
  const [revealed, setRevealed] = useState(false);

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <style>{`
        @keyframes sys-err-pulse {
          0%, 100% { transform: scale(1); opacity: .35; }
          50% { transform: scale(1.18); opacity: 0; }
        }
        @keyframes sys-err-shake {
          0%, 86%, 100% { transform: translateX(0) rotate(0); }
          88% { transform: translateX(-3px) rotate(-1.5deg); }
          90% { transform: translateX(3px) rotate(1.5deg); }
          92% { transform: translateX(-2px) rotate(-1deg); }
          94% { transform: translateX(2px) rotate(1deg); }
        }
        @keyframes sys-err-blink {
          0%, 100% { opacity: 1; }
          50% { opacity: .25; }
        }
        @keyframes sys-err-spark {
          0%, 100% { opacity: 0; transform: translateY(0) scale(.6); }
          50% { opacity: 1; transform: translateY(-8px) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .sys-err-anim { animation: none !important; }
        }
      `}</style>

      <div className="w-full max-w-md text-center">
        <div className="relative mx-auto flex h-44 w-44 items-center justify-center">
          <span
            className="sys-err-anim absolute inset-0 rounded-full bg-danger-500/30"
            style={{ animation: "sys-err-pulse 2.4s ease-in-out infinite" }}
          />
          <span
            className="sys-err-anim absolute inset-4 rounded-full bg-danger-500/20"
            style={{ animation: "sys-err-pulse 2.4s ease-in-out .5s infinite" }}
          />

          <div
            className="sys-err-anim relative"
            style={{ animation: "sys-err-shake 4s ease-in-out infinite" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/system-error.jpg"
              alt="خطای سیستم"
              className="h-36 w-36 rounded-full border-4 border-white object-cover shadow-[0_14px_20px_rgba(193,97,90,0.35)]"
            />
            <span className="absolute -right-1 -top-1 flex h-9 w-9 items-center justify-center rounded-full border-4 border-white bg-danger-500 text-lg font-bold leading-none text-white">
              !
            </span>
          </div>

          {/* sparks */}
          {[
            "left-3 top-10",
            "right-2 bottom-12",
            "left-8 bottom-6",
          ].map((pos, i) => (
            <span
              key={pos}
              className={`sys-err-anim absolute ${pos} h-1.5 w-1.5 rounded-full bg-sand-300`}
              style={{ animation: `sys-err-spark 2.2s ease-in-out ${i * 0.7}s infinite` }}
            />
          ))}
        </div>

        <h1 className="mt-4 font-display text-xl font-bold text-cocoa-900">
          این یک تهدید است
        </h1>
        <p className="mt-2 text-sm leading-7 text-cocoa-500">
          در حال حاضر در دریافت اطلاعات داشبورد اختلال پیش آمده است.
          <br />
          مدیر زیادی گوزگوز می‌کند 💨
        </p>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-danger-500/30 bg-danger-50 px-4 py-1.5 text-xs font-semibold text-danger-500">
          <span
            className="sys-err-anim h-2 w-2 rounded-full bg-danger-500"
            style={{ animation: "sys-err-blink 1.2s ease-in-out infinite" }}
          />
          کد خطا: ۵۰۳ · سرویس موقتاً در دسترس نیست
        </div>

        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="mt-5 block w-full text-sm font-semibold text-sand-500 underline underline-offset-4 transition hover:text-sand-400"
        >
          برای حل مشکل اینجا کلیک کنید
        </button>
      </div>

      {revealed && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setRevealed(false)}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black/70 p-4"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/system-error-2.jpg"
            alt=""
            className="max-h-[85vh] max-w-full rounded-3xl border-4 border-white object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
