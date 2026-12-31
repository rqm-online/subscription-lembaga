"use client";

import type { HomePageConfig } from "@/lib/home-config";
import type { HomeProfilInfo } from "./home-shared";
import { HomeHeroSection, HomeNavbar } from "./HomeHeroSection";
import { renderHomeBodySection } from "./HomeBodySections";
import type { FeatureKey } from "@/lib/features";

export interface HomePageRendererProps {
  config: HomePageConfig;
  profil: HomeProfilInfo;
  isPreview?: boolean;
  lockedFeatures?: FeatureKey[];
}

export function HomePageRenderer({
  config,
  profil,
  isPreview = false,
  lockedFeatures = [],
}: HomePageRendererProps) {
  const firstVisible = config.sectionOrder.find((k) => config.sectionsVisible[k]);
  const isOverlayNavbar =
    firstVisible === "hero" &&
    (config.templateId === "teladan" || config.templateId === "silaturahim");

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 selection:bg-emerald-500 selection:text-white relative">
      {!isOverlayNavbar && (
        <HomeNavbar
          config={config}
          profil={profil}
          isPreview={isPreview}
          lockedFeatures={lockedFeatures}
        />
      )}

      {config.sectionOrder.map((key) => {
        if (!config.sectionsVisible[key]) return null;
        if (key === "hero") {
          return (
            <div key="hero" className="relative">
              {isOverlayNavbar && (
                <HomeNavbar
                  config={config}
                  profil={profil}
                  isPreview={isPreview}
                  lockedFeatures={lockedFeatures}
                />
              )}
              <HomeHeroSection
                config={config}
                profil={profil}
                isPreview={isPreview}
                lockedFeatures={lockedFeatures}
              />
            </div>
          );
        }
        return renderHomeBodySection(key, { config, profil, isPreview, lockedFeatures });
      })}
    </div>
  );
}
