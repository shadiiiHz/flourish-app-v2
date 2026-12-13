"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MenuItem } from "../config/siteConfig";
import ProductCard from "./ProductCard";
import { CHRISTMAS_THEME_COLORS, SEASONAL_THEMES, YALDA_THEME_COLORS } from "../config/seasonalThemes";
import type { SeasonalThemeId } from "../lib/api";
import Image from "next/image";
import { useSiteStatus } from "@/context/SiteStatusContext";
import { motion } from "framer-motion";

interface SeasonalItemsProps {
  items: MenuItem[];
  theme: SeasonalThemeId;
}

/** Homepage seasonal section (above "new items"): glass panel styled after the season the admin picked. Hidden when empty. */
/** Decorative art lives in public/assets/<season>/{1,2}.svg; seasons without art yet fall back to autumn. */
function SeasonalArt({ season, file, ...props }: { season: SeasonalThemeId; file: 1 | 2; width: number; height: number; className: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <Image
      src={`/assets/${failed ? "autumn" : season}/${file}.svg`}
      alt=""
      onError={() => setFailed(true)}
      {...props}
    />
  );
}

function SeasonalItems({ items, theme: themeId }: SeasonalItemsProps) {
  const { halloweenMode, yaldaMode, christmasMode } = useSiteStatus();
  const trackRef = useRef<HTMLDivElement>(null);
  const [sliderState, setSliderState] = useState({
    overflowing: false,
    atStart: true,
    atEnd: true,
  });

  const updateSliderState = () => {
    const track = trackRef.current;
    if (!track) return;
    const maxScroll = track.scrollWidth - track.clientWidth;
    if (maxScroll <= 4) {
      setSliderState({ overflowing: false, atStart: true, atEnd: true });
      return;
    }
    const pos = Math.abs(track.scrollLeft);
    setSliderState({
      overflowing: true,
      atStart: pos <= 4,
      atEnd: pos >= maxScroll - 4,
    });
  };

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    updateSliderState();

    const handleResize = () => updateSliderState();
    track.addEventListener("scroll", updateSliderState, { passive: true });
    window.addEventListener("resize", handleResize);
    return () => {
      track.removeEventListener("scroll", updateSliderState);
      window.removeEventListener("resize", handleResize);
    };
  }, [items]);

  const scrollByCard = (direction: "prev" | "next") => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.querySelector("article");
    const cardWidth = card?.getBoundingClientRect().width ?? track.clientWidth;
    const gap = parseFloat(getComputedStyle(track).columnGap || "0") || 0;
    const step = cardWidth + gap;
    track.scrollBy({
      left: direction === "next" ? -step : step,
      behavior: "smooth",
    });
  };

  if (items.length === 0) return null;

  const seasonTheme = SEASONAL_THEMES[themeId] ?? SEASONAL_THEMES.spring;
  const theme = christmasMode
    ? { ...seasonTheme, ...CHRISTMAS_THEME_COLORS }
    : yaldaMode
      ? { ...seasonTheme, ...YALDA_THEME_COLORS }
      : seasonTheme;

  return (
    <section className="relative px-3 py-8 sm:px-6">
      <div
        className="relative mx-auto max-w-6xl rounded-[2rem] border p-4 backdrop-blur-xl sm:p-7"
        style={{
          background: theme.panelBackground,
          borderColor: theme.panelBorder,          boxShadow: theme.panelShadow,
        }}
      >
        {christmasMode && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[2rem] opacity-[0.05]"
            style={{
              backgroundImage: "url(/assets/christmas/bells-pattern-tile.webp), url(/assets/christmas/bells-pattern-tile.webp)",
              backgroundRepeat: "repeat",
              backgroundSize: "170px auto",
              backgroundPosition: "0 0, 85px 85px",
            }}
          />
        )}

        {halloweenMode && (
<div className="pointer-events-none absolute left-1/2 top-0 z-20 hidden w-36 -translate-x-1/2 -translate-y-[16%] sm:block md:w-40">
          <motion.div
            animate={{ rotateX: [0, 28, -8, 20, -4, 0], scaleY: [1, 0.94, 1.02, 0.96, 1, 1] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformOrigin: "50% 16%", transformPerspective: 600 }}
          >
            <Image
              src="/assets/halloween/garland.svg"
              alt=""
              width={256}
              height={256}
              className="h-auto w-full"
            />
          </motion.div>
        </div>
)}

        {christmasMode && (
          <div className="pointer-events-none absolute left-1/2 top-0 z-20 hidden w-12 -translate-x-1/2 -translate-y-[2px] sm:block sm:w-14 md:w-16">
            <motion.div
              aria-hidden="true"
              animate={{ rotate: [-1.5, 1.5, -1.5] }}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "50% 0%" }}
            >
              <Image
                src="/assets/christmas/mistletoe-wreath.webp"
                alt=""
                width={519}
                height={800}
                className="h-auto w-full select-none"
              />
            </motion.div>
          </div>
        )}

        {yaldaMode && (
          <Image
            src="/assets/yalda/footer-border.webp"
            alt=""
            aria-hidden="true"
            width={900}
            height={129}
            className="pointer-events-none absolute bottom-[calc(100%-2px)] left-1/2 z-20 h-auto w-20 -translate-x-1/2 select-none sm:w-32"
          />
        )}

        {yaldaMode && (
          <span className="pointer-events-none absolute -top-2 left-0 z-20 flex h-20 w-20 shrink-0 items-start justify-center overflow-hidden md:-top-4 md:h-40 md:w-40">
            <Image
              src="/assets/yalda/pomegranate-branch.webp"
              alt=""
              width={825}
              height={640}
              className="h-full w-full object-contain"
            />
          </span>
        )}

        {!halloweenMode && !yaldaMode && !christmasMode && themeId !== "winter" && (
        <span className="pointer-events-none absolute top-0 left-0 z-20 flex h-25 w-25 shrink-0 items-start justify-center overflow-hidden md:-top-8 md:h-64 md:w-64">
          <SeasonalArt
            season={themeId}
            file={2}
            width={100}
            height={100}
            className="h-full w-full object-contain"
          />
        </span>
        )}

        <div className="mb-6 flex items-center gap-3 sm:mb-8">
          {halloweenMode && (
<Image
            src="/assets/halloween/candles.svg"
            alt=""
            width={80}
            height={80}
            className="h-12 w-12 shrink-0 object-contain md:h-20 md:w-20"
          />
)}
          {yaldaMode && (
            <motion.span
              aria-hidden="true"
              className="flex shrink-0"
              animate={{ rotate: [-3, 3, -3], y: [0, -2, 0], scale: [1, 1.03, 1] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "50% 80%" }}
            >
              <Image
                src="/assets/yalda/watermelon.webp"
                alt=""
                width={400}
                height={249}
                className="h-10 w-10 shrink-0 object-contain md:h-18 md:w-18"
              />
            </motion.span>
          )}
          {christmasMode && (
            <Image
              src="/assets/christmas/gingerbread.webp"
              alt=""
              aria-hidden="true"
              width={492}
              height={512}
              className="h-8 w-8 shrink-0 object-contain md:h-14 md:w-14"
            />
          )}
          {!halloweenMode && !yaldaMode && !christmasMode && (
          <span className="flex h-10 w-10 md:h-18 md:w-18 items-center justify-center shrink-0 overflow-hidden bg-transparent">
            <SeasonalArt
              season={themeId}
              file={1}
              width={72}
              height={72}
              className="h-full w-full object-contain"
            />
          </span>
          )}
          <div className={yaldaMode ? "pl-16 md:pl-0" : undefined}>
            <h2
              className="font-display text-xl font-bold sm:text-2xl"
              style={{ color: theme.titleColor }}
            >
              {theme.title}
            </h2>
            <p
              className="mt-0.5 text-xs sm:text-sm"
              style={{ color: theme.accent }}
            >
              {theme.subtitle}
            </p>
          </div>
        </div>

        <div className="relative">
          {/* Santa's sleigh rests on the first card (bottom on its top edge), gently rocking. */}
          {christmasMode && (
            <div className="pointer-events-none absolute bottom-[calc(100%-0.25rem)] left-[4.25rem] z-20 w-14 md:left-7 md:w-24">
              <motion.div
                aria-hidden="true"
                animate={{ y: [0, -4, 0], rotate: [-2, 2, -2] }}
                transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }}
                style={{ transformOrigin: "50% 90%" }}
              >
                <Image
                  src="/assets/christmas/santa-sleigh.webp"
                  alt=""
                  width={800}
                  height={731}
                  className="h-auto w-full select-none"
                />
              </motion.div>
            </div>
          )}
          {/* Winter snowman stands on the first card (feet on its top edge). */}
          {!halloweenMode && !yaldaMode && !christmasMode && themeId === "winter" && (
            <Image
              src="/assets/winter/snowman.webp"
              alt=""
              aria-hidden="true"
              width={340}
              height={500}
              className="pointer-events-none absolute bottom-[calc(100%-0.25rem)] left-16 z-20 h-auto w-12 select-none md:left-10 md:w-20"
            />
          )}
          {halloweenMode && (
<div className="pointer-events-none absolute bottom-[calc(100%-0.25rem)] left-[calc(100%_-_12px_-_(100%_-_16px)/1.08_+_1rem)] z-20 w-20 translate-y-[12.5%] md:left-6 md:w-44">
            <motion.div
              animate={{ rotate: [-3, 3, -3], scaleY: [1, 1.03, 1] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "50% 87.5%" }}
            >
              <Image
                src="/assets/halloween/ghost-pumpkin-teacup.svg"
                alt=""
                width={256}
                height={256}
                className="h-auto w-full"
              />
            </motion.div>
          </div>
)}
          <div
            ref={trackRef}
            className="grid grid-flow-col auto-cols-[calc((100%_-_1rem)/1.08)] gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth px-1 pb-4 pt-1 sm:auto-cols-[calc((100%_-_2.5rem)/3)] sm:gap-5 lg:auto-cols-[calc((100%_-_5rem)/4)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((item) => (
              <ProductCard key={item.id} item={item} />
            ))}
          </div>

          {sliderState.overflowing && (
            <>
              <button
                type="button"
                aria-label="آیتم‌های قبلی"
                onClick={() => scrollByCard("prev")}
                disabled={sliderState.atStart}
                className="absolute right-0 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 translate-x-1/3 items-center justify-center rounded-full border border-white/70 bg-white/80 text-cocoa-700 backdrop-blur shadow-[0_16px_40px_-24px_rgba(138,84,39,0.5)] transition-opacity disabled:pointer-events-none disabled:opacity-0 sm:h-12 sm:w-12"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="آیتم‌های بعدی"
                onClick={() => scrollByCard("next")}
                disabled={sliderState.atEnd}
                className="absolute left-0 top-1/2 z-10 flex h-10 w-10 -translate-x-1/3 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-white/80 text-cocoa-700 backdrop-blur shadow-[0_16px_40px_-24px_rgba(138,84,39,0.5)] transition-opacity disabled:pointer-events-none disabled:opacity-0 sm:h-12 sm:w-12"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default SeasonalItems;
