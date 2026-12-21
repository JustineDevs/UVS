"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

type StorySlide = {
  eyebrow: string;
  title: string;
  description: string;
  note: string;
  image: string;
  imageAlt: string;
};

export function AboutStoryCarousel({
  slides,
}: {
  slides: readonly StorySlide[];
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeSlide = slides[activeIndex];

  if (!activeSlide) return null;

  const showPrevious = () => {
    setActiveIndex((index) => (index - 1 + slides.length) % slides.length);
  };

  const showNext = () => {
    setActiveIndex((index) => (index + 1) % slides.length);
  };

  return (
    <section className="overflow-hidden" aria-label="Our product story">
      <div className="grid lg:grid-cols-[minmax(0,1.08fr)_minmax(18rem,0.92fr)]">
        <div
          className="aspect-[4/3] bg-surface-container-high bg-cover bg-center lg:aspect-auto lg:min-h-[30rem]"
          role="img"
          aria-label={activeSlide.imageAlt}
          style={{ backgroundImage: `url(${activeSlide.image})` }}
        />
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:p-10">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              {activeSlide.eyebrow}
            </p>
            <h2 className="mt-3 text-balance font-headline text-3xl font-bold leading-tight tracking-tight text-primary sm:text-4xl">
              {activeSlide.title}
            </h2>
            <p className="mt-5 text-base leading-7 text-on-surface-variant">
              {activeSlide.description}
            </p>
            <div className="mt-7 border-t border-outline-variant/20 pt-5">
              <p className="text-sm font-semibold leading-6 text-primary">
                {activeSlide.note}
              </p>
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between gap-4 border-t border-outline-variant/20 pt-5">
            <div className="flex items-center gap-2" aria-label="Story slides">
              {slides.map((slide, index) => (
                <button
                  key={slide.title}
                  type="button"
                  aria-label={`Show story slide ${index + 1}: ${slide.title}`}
                  aria-current={index === activeIndex ? "true" : undefined}
                  onClick={() => setActiveIndex(index)}
                  className={`h-2 rounded-full transition-[width,background-color] ${
                    index === activeIndex
                      ? "w-8 bg-primary"
                      : "w-2 bg-outline-variant/50 hover:bg-primary/60"
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={showPrevious}
                aria-label="Previous story slide"
                className="flex size-10 items-center justify-center rounded-full border border-outline-variant/30 text-primary transition-colors hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={showNext}
                aria-label="Next story slide"
                className="flex size-10 items-center justify-center rounded-full bg-primary text-on-primary transition-colors hover:bg-primary/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
