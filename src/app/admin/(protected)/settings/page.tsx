"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Flower2,
  TreePine,
  ImagePlus,
  Ghost,
  KeyRound,
  Snowflake,
  Store,
  Trash2,
  Truck,
  Upload,
} from "lucide-react";
import {
  ApiError,
  adminChangePassword,
  adminCreateHeroSlide,
  adminDeleteHeroSlide,
  adminGetHeroSlides,
  adminGetSettings,
  adminUpdateHeroSlide,
  adminUpdateSettings,
  adminUploadImage,
  apiUploadUrl,
  revalidateCatalog,
  type SeasonalThemeId,
} from "@/lib/api";
import { SEASONAL_THEMES, SEASONAL_THEME_IDS } from "@/config/seasonalThemes";
import { digitsOnly, formatThousands } from "@/lib/formatNumber";
import type { AdminHeroSlide } from "@/types/admin";

interface PasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const EMPTY_PASSWORD_FORM: PasswordFormValues = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

const passwordValidationSchema = Yup.object({
  currentPassword: Yup.string().required("رمز عبور فعلی را وارد کنید"),
  newPassword: Yup.string()
    .min(8, "رمز عبور جدید باید حداقل ۸ کاراکتر باشد")
    .required("رمز عبور جدید را وارد کنید"),
  confirmPassword: Yup.string()
    .oneOf([Yup.ref("newPassword")], "تکرار رمز عبور با رمز جدید یکسان نیست")
    .required("تکرار رمز عبور را وارد کنید"),
});

interface FormValues {
  shippingCostUpTo5Km: string;
  shippingCostOver5Km: string;
  maxDeliveryRadiusKm: string;
  siteClosed: boolean;
  businessHoursEnabled: boolean;
  businessHoursStart: string;
  businessHoursEnd: string;
}

const EMPTY_FORM: FormValues = {
  shippingCostUpTo5Km: "0",
  shippingCostOver5Km: "0",
  maxDeliveryRadiusKm: "8",
  siteClosed: false,
  businessHoursEnabled: true,
  businessHoursStart: "09:00",
  businessHoursEnd: "22:30",
};

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const validationSchema = Yup.object({
  shippingCostUpTo5Km: Yup.number()
    .typeError("هزینه ارسال باید عدد باشد")
    .min(0, "هزینه ارسال نمی‌تواند منفی باشد"),
  shippingCostOver5Km: Yup.number()
    .typeError("هزینه ارسال باید عدد باشد")
    .min(0, "هزینه ارسال نمی‌تواند منفی باشد"),
  maxDeliveryRadiusKm: Yup.number()
    .typeError("شعاع باید عدد باشد")
    .min(1, "شعاع باید حداقل ۱ کیلومتر باشد"),
  businessHoursStart: Yup.string().matches(TIME_REGEX, "ساعت نامعتبر است"),
  businessHoursEnd: Yup.string().matches(TIME_REGEX, "ساعت نامعتبر است"),
});

function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const formik = useFormik<FormValues>({
    initialValues: EMPTY_FORM,
    validationSchema,
    onSubmit: async (values, helpers) => {
      setError(null);
      setSuccess(false);
      try {
        await adminUpdateSettings({
          shippingCostUpTo5Km: Number(values.shippingCostUpTo5Km) || 0,
          shippingCostOver5Km: Number(values.shippingCostOver5Km) || 0,
          maxDeliveryRadiusKm: Number(values.maxDeliveryRadiusKm) || 8,
          siteClosed: values.siteClosed,
          businessHoursEnabled: values.businessHoursEnabled,
          businessHoursStart: values.businessHoursStart,
          businessHoursEnd: values.businessHoursEnd,
        });
        setSuccess(true);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "خطا در ذخیره‌سازی");
      } finally {
        helpers.setSubmitting(false);
      }
    },
  });

  useEffect(() => {
    adminGetSettings()
      .then((s) => {
        formik.resetForm({
          values: {
            shippingCostUpTo5Km: String(s.shippingCostUpTo5Km),
            shippingCostOver5Km: String(s.shippingCostOver5Km),
            maxDeliveryRadiusKm: String(s.maxDeliveryRadiusKm),
            siteClosed: s.siteClosed,
            businessHoursEnabled: s.businessHoursEnabled,
            businessHoursStart: s.businessHoursStart,
            businessHoursEnd: s.businessHoursEnd,
          },
        });
        setMenuBannerImage(s.menuBannerImage);
        setSeasonalTheme(s.seasonalTheme ?? "spring");
        setHalloweenMode(s.halloweenMode ?? false);
        setYaldaMode(s.yaldaMode ?? false);
        setChristmasMode(s.christmasMode ?? false);
      })
      .finally(() => setLoading(false));
  }, []);

  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const passwordFormik = useFormik<PasswordFormValues>({
    initialValues: EMPTY_PASSWORD_FORM,
    validationSchema: passwordValidationSchema,
    onSubmit: async (values, helpers) => {
      setPasswordError(null);
      setPasswordSuccess(false);
      try {
        await adminChangePassword(values.currentPassword, values.newPassword);
        setPasswordSuccess(true);
        helpers.resetForm();
      } catch (err) {
        setPasswordError(
          err instanceof ApiError ? err.message : "خطا در تغییر رمز عبور",
        );
      } finally {
        helpers.setSubmitting(false);
      }
    },
  });

  const [seasonalTheme, setSeasonalTheme] = useState<SeasonalThemeId>("spring");
  const [themeSaving, setThemeSaving] = useState(false);
  const [themeError, setThemeError] = useState<string | null>(null);

  const handleThemeChange = async (theme: SeasonalThemeId) => {
    if (theme === seasonalTheme || themeSaving) return;
    const previous = seasonalTheme;
    setThemeError(null);
    setThemeSaving(true);
    setSeasonalTheme(theme);
    try {
      await adminUpdateSettings({ seasonalTheme: theme });
      revalidateCatalog();
    } catch (err) {
      setSeasonalTheme(previous);
      setThemeError(err instanceof ApiError ? err.message : "خطا در ذخیره‌سازی");
    } finally {
      setThemeSaving(false);
    }
  };

  const [halloweenMode, setHalloweenMode] = useState(false);
  const [halloweenSaving, setHalloweenSaving] = useState(false);
  const [halloweenError, setHalloweenError] = useState<string | null>(null);

  const [yaldaMode, setYaldaMode] = useState(false);
  const [yaldaSaving, setYaldaSaving] = useState(false);
  const [yaldaError, setYaldaError] = useState<string | null>(null);

  const [christmasMode, setChristmasMode] = useState(false);
  const [christmasSaving, setChristmasSaving] = useState(false);
  const [christmasError, setChristmasError] = useState<string | null>(null);

  // Halloween, Yalda and Christmas decorate the same spots, so turning one on switches the others off.
  const handleDecorationToggle = async (key: "halloweenMode" | "yaldaMode" | "christmasMode") => {
    const modes = { halloweenMode, yaldaMode, christmasMode };
    const setters = {
      halloweenMode: setHalloweenMode,
      yaldaMode: setYaldaMode,
      christmasMode: setChristmasMode,
    };
    const savingSetters = {
      halloweenMode: setHalloweenSaving,
      yaldaMode: setYaldaSaving,
      christmasMode: setChristmasSaving,
    };
    const errorSetters = {
      halloweenMode: setHalloweenError,
      yaldaMode: setYaldaError,
      christmasMode: setChristmasError,
    };
    if (halloweenSaving || yaldaSaving || christmasSaving) return;
    const turningOn = !modes[key];
    const previous = modes;
    errorSetters[key](null);
    savingSetters[key](true);
    const next = { halloweenMode: false, yaldaMode: false, christmasMode: false, [key]: turningOn };
    // Turning a decoration off leaves the others untouched; turning one on clears the rest.
    const payload = turningOn ? next : { [key]: false };
    (Object.keys(setters) as (keyof typeof setters)[]).forEach((k) => {
      if (turningOn || k === key) setters[k](next[k]);
    });
    try {
      await adminUpdateSettings(payload);
    } catch (err) {
      (Object.keys(setters) as (keyof typeof setters)[]).forEach((k) => setters[k](previous[k]));
      errorSetters[key](err instanceof ApiError ? err.message : "خطا در ذخیره‌سازی");
    } finally {
      savingSetters[key](false);
    }
  };

  const [menuBannerImage, setMenuBannerImage] = useState<string | null>(null);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);

  const handleBannerUpload = async (file: File) => {
    setBannerError(null);
    setBannerUploading(true);
    try {
      const { url } = await adminUploadImage(file);
      await adminUpdateSettings({ menuBannerImage: url });
      setMenuBannerImage(url);
      revalidateCatalog();
    } catch (err) {
      setBannerError(
        err instanceof ApiError ? err.message : "خطا در آپلود بنر",
      );
    } finally {
      setBannerUploading(false);
    }
  };

  const [heroSlides, setHeroSlides] = useState<AdminHeroSlide[]>([]);
  const [heroLoading, setHeroLoading] = useState(true);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [heroUploading, setHeroUploading] = useState(false);
  const [newSlideImage, setNewSlideImage] = useState("");
  const heroFileInputRef = useRef<HTMLInputElement>(null);

  const loadHeroSlides = useCallback(() => {
    setHeroLoading(true);
    adminGetHeroSlides()
      .then(setHeroSlides)
      .finally(() => setHeroLoading(false));
  }, []);

  useEffect(() => {
    loadHeroSlides();
  }, [loadHeroSlides]);

  const handleHeroUpload = async (file: File) => {
    setHeroError(null);
    setHeroUploading(true);
    try {
      const { url } = await adminUploadImage(file);
      setNewSlideImage(url);
    } catch (err) {
      setHeroError(
        err instanceof ApiError ? err.message : "خطا در آپلود تصویر",
      );
    } finally {
      setHeroUploading(false);
    }
  };

  const handleAddSlide = async () => {
    if (!newSlideImage) return;
    setHeroError(null);
    try {
      const maxSortOrder = heroSlides.reduce(
        (max, s) => Math.max(max, s.sortOrder),
        -1,
      );
      await adminCreateHeroSlide({
        image: newSlideImage,
        sortOrder: maxSortOrder + 1,
      });
      setNewSlideImage("");
      loadHeroSlides();
      revalidateCatalog();
    } catch (err) {
      setHeroError(
        err instanceof ApiError ? err.message : "خطا در افزودن اسلاید",
      );
    }
  };

  const handleDeleteSlide = async (id: string) => {
    setHeroError(null);
    try {
      await adminDeleteHeroSlide(id);
      loadHeroSlides();
      revalidateCatalog();
    } catch (err) {
      setHeroError(err instanceof ApiError ? err.message : "خطا در حذف اسلاید");
    }
  };

  const handleMoveSlide = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= heroSlides.length) return;
    setHeroError(null);
    try {
      const a = heroSlides[index];
      const b = heroSlides[target];
      await Promise.all([
        adminUpdateHeroSlide(a.id, { sortOrder: b.sortOrder }),
        adminUpdateHeroSlide(b.id, { sortOrder: a.sortOrder }),
      ]);
      loadHeroSlides();
      revalidateCatalog();
    } catch (err) {
      setHeroError(
        err instanceof ApiError ? err.message : "خطا در جابه‌جایی اسلاید",
      );
    }
  };

  return (
    <div>
      <h1 className="font-display text-xl font-bold text-cocoa-900">تنظیمات</h1>

      <div className="mt-4 columns-1 gap-4 lg:columns-2">
      <form
        onSubmit={formik.handleSubmit}
        className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5"
      >
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <Store className="h-4.5 w-4.5 text-sand-500" />
          وضعیت سفارش‌گیری
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          با فعال کردن این گزینه، ثبت سفارش فوری در سایت بسته می‌شود و مشتریان
          فقط می‌توانند پیش‌سفارش ثبت کنند. یک بنر روی همه صفحات سایت این موضوع
          را به مشتریان اطلاع می‌دهد.
        </p>
        <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-cocoa-700">
          <input
            type="checkbox"
            name="siteClosed"
            checked={formik.values.siteClosed}
            onChange={formik.handleChange}
            className="h-4 w-4 rounded border-cocoa-900/20 accent-sand-500"
          />
          تعطیلی سایت — فقط امکان ثبت پیش‌سفارش
        </label>

        <div className="my-5 h-px bg-cocoa-900/10" />

        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <Clock className="h-4.5 w-4.5 text-sand-500" />
          ساعت کاری
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          خارج از این بازه، سایت به‌صورت خودکار تعطیل می‌شود و فقط امکان
          ثبت پیش‌سفارش وجود دارد — مستقل از تعطیلی دستی بالا.
        </p>
        <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-cocoa-700">
          <input
            type="checkbox"
            name="businessHoursEnabled"
            checked={formik.values.businessHoursEnabled}
            onChange={formik.handleChange}
            className="h-4 w-4 rounded border-cocoa-900/20 accent-sand-500"
          />
          محدود کردن سفارش‌گیری به ساعت کاری
        </label>
        {formik.values.businessHoursEnabled && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                از ساعت
              </label>
              <input
                type="time"
                dir="ltr"
                name="businessHoursStart"
                value={formik.values.businessHoursStart}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
              />
              {formik.touched.businessHoursStart &&
                formik.errors.businessHoursStart && (
                  <p className="mt-1 text-xs font-semibold text-danger-500">
                    {formik.errors.businessHoursStart}
                  </p>
                )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                تا ساعت
              </label>
              <input
                type="time"
                dir="ltr"
                name="businessHoursEnd"
                value={formik.values.businessHoursEnd}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
              />
              {formik.touched.businessHoursEnd &&
                formik.errors.businessHoursEnd && (
                  <p className="mt-1 text-xs font-semibold text-danger-500">
                    {formik.errors.businessHoursEnd}
                  </p>
                )}
            </div>
          </div>
        )}

        <div className="my-5 h-px bg-cocoa-900/10" />

        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <Truck className="h-4.5 w-4.5 text-sand-500" />
          هزینه ارسال بر اساس فاصله از فلوریش
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          هزینه ارسال بر اساس فاصله آدرس تحویل مشتری تا کافه فلوریش محاسبه
          می‌شود.
        </p>

        {loading ? (
          <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                هزینه ارسال تا ۵ کیلومتر (تومان)
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                name="shippingCostUpTo5Km"
                value={formatThousands(formik.values.shippingCostUpTo5Km)}
                onChange={(e) =>
                  formik.setFieldValue(
                    "shippingCostUpTo5Km",
                    digitsOnly(e.target.value),
                  )
                }
                onBlur={formik.handleBlur}
                className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
              />
              {formik.touched.shippingCostUpTo5Km &&
                formik.errors.shippingCostUpTo5Km && (
                  <p className="mt-1 text-xs font-semibold text-danger-500">
                    {formik.errors.shippingCostUpTo5Km}
                  </p>
                )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                هزینه ارسال بیشتر از ۵ کیلومتر (تومان)
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                name="shippingCostOver5Km"
                value={formatThousands(formik.values.shippingCostOver5Km)}
                onChange={(e) =>
                  formik.setFieldValue(
                    "shippingCostOver5Km",
                    digitsOnly(e.target.value),
                  )
                }
                onBlur={formik.handleBlur}
                className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
              />
              {formik.touched.shippingCostOver5Km &&
                formik.errors.shippingCostOver5Km && (
                  <p className="mt-1 text-xs font-semibold text-danger-500">
                    {formik.errors.shippingCostOver5Km}
                  </p>
                )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                شعاع محدوده سرویس‌دهی (کیلومتر)
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                name="maxDeliveryRadiusKm"
                value={digitsOnly(formik.values.maxDeliveryRadiusKm)}
                onChange={(e) =>
                  formik.setFieldValue(
                    "maxDeliveryRadiusKm",
                    digitsOnly(e.target.value),
                  )
                }
                onBlur={formik.handleBlur}
                className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
              />
              <p className="mt-1 text-xs text-cocoa-500">
                آدرس‌های خارج از این شعاع فقط می‌توانند مراجعه حضوری ثبت کنند.
              </p>
              {formik.touched.maxDeliveryRadiusKm &&
                formik.errors.maxDeliveryRadiusKm && (
                  <p className="mt-1 text-xs font-semibold text-danger-500">
                    {formik.errors.maxDeliveryRadiusKm}
                  </p>
                )}
            </div>
          </div>
        )}

        {error && (
          <p className="mt-3 text-xs font-semibold text-danger-500">{error}</p>
        )}
        {success && (
          <p className="mt-3 text-xs font-semibold text-sand-500">
            تغییرات ذخیره شد
          </p>
        )}

        <button
          type="submit"
          disabled={formik.isSubmitting || loading}
          className="mt-4 rounded-full bg-sand-500 px-5 py-2.5 text-sm font-bold text-white shadow-[0_10px_20px_-8px_rgba(164,72,25,0.6)] transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-60"
        >
          {formik.isSubmitting ? "در حال ذخیره…" : "ذخیره تغییرات"}
        </button>
      </form>

      <form
        onSubmit={passwordFormik.handleSubmit}
        className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5"
      >
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <KeyRound className="h-4.5 w-4.5 text-sand-500" />
          تغییر رمز عبور
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          برای تغییر رمز عبور ورود به پنل ادمین، رمز فعلی و رمز جدید را وارد
          کنید.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-cocoa-600">
              رمز عبور فعلی
            </label>
            <input
              type="password"
              name="currentPassword"
              value={passwordFormik.values.currentPassword}
              onChange={passwordFormik.handleChange}
              onBlur={passwordFormik.handleBlur}
              className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
            />
            {passwordFormik.touched.currentPassword &&
              passwordFormik.errors.currentPassword && (
                <p className="mt-1 text-xs font-semibold text-danger-500">
                  {passwordFormik.errors.currentPassword}
                </p>
              )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-cocoa-600">
              رمز عبور جدید
            </label>
            <input
              type="password"
              name="newPassword"
              value={passwordFormik.values.newPassword}
              onChange={passwordFormik.handleChange}
              onBlur={passwordFormik.handleBlur}
              className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
            />
            {passwordFormik.touched.newPassword &&
              passwordFormik.errors.newPassword && (
                <p className="mt-1 text-xs font-semibold text-danger-500">
                  {passwordFormik.errors.newPassword}
                </p>
              )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-cocoa-600">
              تکرار رمز عبور جدید
            </label>
            <input
              type="password"
              name="confirmPassword"
              value={passwordFormik.values.confirmPassword}
              onChange={passwordFormik.handleChange}
              onBlur={passwordFormik.handleBlur}
              className="w-full rounded-xl border border-cocoa-900/10 px-3 py-2.5 text-sm outline-none focus:border-sand-400"
            />
            {passwordFormik.touched.confirmPassword &&
              passwordFormik.errors.confirmPassword && (
                <p className="mt-1 text-xs font-semibold text-danger-500">
                  {passwordFormik.errors.confirmPassword}
                </p>
              )}
          </div>
        </div>

        {passwordError && (
          <p className="mt-3 text-xs font-semibold text-danger-500">
            {passwordError}
          </p>
        )}
        {passwordSuccess && (
          <p className="mt-3 text-xs font-semibold text-sand-500">
            رمز عبور با موفقیت تغییر کرد
          </p>
        )}

        <button
          type="submit"
          disabled={passwordFormik.isSubmitting}
          className="mt-4 rounded-full bg-sand-500 px-5 py-2.5 text-sm font-bold text-white shadow-[0_10px_20px_-8px_rgba(164,72,25,0.6)] transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-60"
        >
          {passwordFormik.isSubmitting ? "در حال تغییر…" : "تغییر رمز عبور"}
        </button>
      </form>

      <div className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <Ghost className="h-4.5 w-4.5 text-sand-500" />
          تزئینات هالووین
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          با روشن بودن این گزینه، تصاویر و انیمیشن‌های هالووین (روح، گارلند، گربه، کدوها و …) در سایت نمایش داده
          می‌شوند. با خاموش کردن آن، سایت بلافاصله به ظاهر عادی خودش برمی‌گردد و هر وقت خواستید می‌توانید دوباره روشنش کنید.
        </p>
        {loading ? (
          <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
        ) : (
          <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-cocoa-700">
            <input
              type="checkbox"
              checked={halloweenMode}
              onChange={() => handleDecorationToggle("halloweenMode")}
              disabled={halloweenSaving || yaldaSaving || christmasSaving}
              className="h-4 w-4 rounded border-cocoa-900/20 accent-sand-500"
            />
            نمایش تزئینات هالووین
          </label>
        )}
        {halloweenError && <p className="mt-3 text-xs font-semibold text-danger-500">{halloweenError}</p>}
      </div>

      <div className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <Snowflake className="h-4.5 w-4.5 text-sand-500" />
          تزئینات شب یلدا
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          با روشن بودن این گزینه، تصاویر و انیمیشن‌های شب یلدا در سایت نمایش داده می‌شوند. با خاموش کردن آن، سایت
          بلافاصله به ظاهر عادی خودش برمی‌گردد. روشن کردن این گزینه، تزئینات هالووین و کریسمس را خاموش می‌کند.
        </p>
        {loading ? (
          <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
        ) : (
          <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-cocoa-700">
            <input
              type="checkbox"
              checked={yaldaMode}
              onChange={() => handleDecorationToggle("yaldaMode")}
              disabled={halloweenSaving || yaldaSaving || christmasSaving}
              className="h-4 w-4 rounded border-cocoa-900/20 accent-sand-500"
            />
            نمایش تزئینات شب یلدا
          </label>
        )}
        {yaldaError && <p className="mt-3 text-xs font-semibold text-danger-500">{yaldaError}</p>}
      </div>

      <div className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <TreePine className="h-4.5 w-4.5 text-sand-500" />
          تزئینات کریسمس
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          با روشن بودن این گزینه، تصاویر و انیمیشن‌های کریسمس در سایت نمایش داده می‌شوند. با خاموش کردن آن، سایت
          بلافاصله به ظاهر عادی خودش برمی‌گردد. روشن کردن این گزینه، تزئینات هالووین و یلدا را خاموش می‌کند.
        </p>
        {loading ? (
          <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
        ) : (
          <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-cocoa-700">
            <input
              type="checkbox"
              checked={christmasMode}
              onChange={() => handleDecorationToggle("christmasMode")}
              disabled={halloweenSaving || yaldaSaving || christmasSaving}
              className="h-4 w-4 rounded border-cocoa-900/20 accent-sand-500"
            />
            نمایش تزئینات کریسمس
          </label>
        )}
        {christmasError && <p className="mt-3 text-xs font-semibold text-danger-500">{christmasError}</p>}
      </div>

      <div className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <Flower2 className="h-4.5 w-4.5 text-sand-500" />
          طراحی بخش فصلی صفحه اصلی
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          طراحی بخش «فصلی» بالای آیتم‌های جدید را انتخاب کنید. این بخش فقط وقتی نمایش داده می‌شود که
          حداقل یک محصول برایش علامت خورده باشد.
        </p>

        {loading ? (
          <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3">
            {SEASONAL_THEME_IDS.map((id) => {
              const theme = SEASONAL_THEMES[id];
              const selected = id === seasonalTheme;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleThemeChange(id)}
                  disabled={themeSaving}
                  aria-pressed={selected}
                  className={`overflow-hidden rounded-2xl border-2 text-right transition disabled:opacity-70 ${
                    selected ? "border-sand-500 shadow-md" : "border-transparent hover:border-sand-200"
                  }`}
                >
                  <div className="relative h-20" style={{ background: theme.swatch }}>
                    <div
                      className="absolute inset-3 rounded-xl border backdrop-blur-md"
                      style={{ background: theme.panelBackground, borderColor: theme.panelBorder }}
                    />
                    <span
                      className="absolute right-5 top-5 h-5 w-5 rounded-full"
                      style={{ background: theme.badgeBackground }}
                    />
                  </div>
                  <div className="bg-sand-50/60 px-3 py-2 text-xs font-bold text-cocoa-900">
                    {theme.label}
                    {selected && <span className="mr-1 font-semibold text-sand-500">(فعال)</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {themeError && <p className="mt-3 text-xs font-semibold text-danger-500">{themeError}</p>}
      </div>

      <div className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <ImagePlus className="h-4.5 w-4.5 text-sand-500" />
          بنر صفحه منو
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          تصویر پس‌زمینه‌ی بالای صفحه‌ی منو (پشت عنوان «بوتیک نان و شیرینی
          فلوریش»).
        </p>
        <p className="mt-2 rounded-xl bg-sand-50/60 p-3 text-xs leading-6 text-cocoa-600">
          راهنمای سایز عکس: افقی و کشیده، حدود{" "}
          <span dir="ltr" className="font-semibold">
            1600×800
          </span>{" "}
          پیکسل و حجمش کمتر از ۵۰۰ کیلوبایت.
        </p>

        {loading ? (
          <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
        ) : (
          <div className="mt-4 flex items-center gap-3">
            <img
              src={apiUploadUrl(menuBannerImage || "/assets/cat-banner.jpg")}
              alt=""
              className="h-16 w-28 rounded-lg border border-sand-100 object-cover"
            />
            <input
              ref={bannerFileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleBannerUpload(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => bannerFileInputRef.current?.click()}
              disabled={bannerUploading}
              className="flex items-center gap-1.5 rounded-full border border-sand-200 px-3.5 py-2 text-xs font-bold text-cocoa-700 transition hover:bg-sand-50 disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {bannerUploading ? "در حال آپلود…" : "تغییر بنر"}
            </button>
          </div>
        )}

        {bannerError && (
          <p className="mt-3 text-xs font-semibold text-danger-500">
            {bannerError}
          </p>
        )}
      </div>

      <div className="mb-4 break-inside-avoid rounded-[1.5rem] border border-sand-100 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-cocoa-900">
          <ImagePlus className="h-4.5 w-4.5 text-sand-500" />
          اسلایدر صفحه اصلی
        </h2>
        <p className="mt-1 text-xs text-cocoa-500">
          تصاویری که بالای صفحه‌ی اصلی سایت به‌صورت چرخشی نمایش داده می‌شوند.
        </p>
        <p className="mt-2 rounded-xl bg-sand-50/60 p-3 text-xs leading-6 text-cocoa-600">
          راهنمای سایز عکس: بهتره تصویر افقی و کشیده باشه، حدود{" "}
          <span dir="ltr" className="font-semibold">
            1600×600
          </span>{" "}
          پیکسل (نسبت تقریبی ۲.۷ به ۱) و حجمش کمتر از ۵۰۰ کیلوبایت. چون تصویر
          همیشه کل کادر رو پر می‌کنه، عکس‌های خیلی عمودی یا مربعی ممکنه از طرفین
          بریده بشن.
        </p>

        {heroLoading ? (
          <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
        ) : (
          <div className="mt-4 flex flex-col gap-2">
            {heroSlides.length === 0 && (
              <p className="text-xs text-cocoa-500">
                هنوز اسلایدی اضافه نشده است.
              </p>
            )}
            {heroSlides.map((slide, i) => (
              <div
                key={slide.id}
                className="flex items-center gap-3 rounded-xl border border-cocoa-900/10 p-2.5"
              >
                <img
                  src={apiUploadUrl(slide.image)}
                  alt=""
                  className="h-14 w-24 shrink-0 rounded-lg object-cover"
                />
                <p className="flex-1 text-sm font-semibold text-cocoa-900">
                  اسلاید {(i + 1).toLocaleString("fa-IR")}
                </p>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleMoveSlide(i, -1)}
                    disabled={i === 0}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-cocoa-900/10 text-cocoa-700 transition hover:bg-sand-50 disabled:opacity-30"
                    aria-label="جابه‌جایی به بالا"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveSlide(i, 1)}
                    disabled={i === heroSlides.length - 1}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-cocoa-900/10 text-cocoa-700 transition hover:bg-sand-50 disabled:opacity-30"
                    aria-label="جابه‌جایی به پایین"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSlide(slide.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-danger-500/30 text-danger-500 transition hover:bg-danger-50"
                    aria-label="حذف"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="my-5 h-px bg-cocoa-900/10" />

        <h3 className="text-xs font-bold text-cocoa-900">افزودن اسلاید جدید</h3>
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <input
              ref={heroFileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleHeroUpload(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => heroFileInputRef.current?.click()}
              disabled={heroUploading}
              className="flex items-center gap-1.5 rounded-full border border-sand-200 px-3.5 py-2 text-xs font-bold text-cocoa-700 transition hover:bg-sand-50 disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {heroUploading ? "در حال آپلود…" : "انتخاب تصویر"}
            </button>
            {newSlideImage && (
              <img
                src={apiUploadUrl(newSlideImage)}
                alt=""
                className="h-12 w-20 rounded-lg border border-sand-100 object-cover"
              />
            )}
          </div>
          <button
            type="button"
            onClick={handleAddSlide}
            disabled={!newSlideImage || heroUploading}
            className="self-start rounded-full bg-sand-500 px-5 py-2.5 text-sm font-bold text-white shadow-[0_10px_20px_-8px_rgba(164,72,25,0.6)] transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-60"
          >
            افزودن اسلاید
          </button>
        </div>

        {heroError && (
          <p className="mt-3 text-xs font-semibold text-danger-500">
            {heroError}
          </p>
        )}
      </div>
      </div>
    </div>
  );
}

export default AdminSettingsPage;
