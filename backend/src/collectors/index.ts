// All supported platforms, and "which platform is this careers link from?"
import { ashby } from "./ashby";
import { greenhouse } from "./greenhouse";
import { himalayas } from "./himalayas";
import { lever } from "./lever";
import { recruitee } from "./recruitee";
import { smartRecruiters } from "./smartrecruiters";
import { Collector } from "./types";
import { workable } from "./workable";

export const COLLECTORS = {
  smartrecruiters: smartRecruiters,
  greenhouse,
  lever,
  workable,
  ashby,
  recruitee,
  himalayas,
} satisfies Record<string, Collector>;

export type CollectorName = keyof typeof COLLECTORS;

export function detectPlatform(link: string): { adapter: CollectorName; key: string } | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  for (const [adapter, collector] of Object.entries(COLLECTORS) as [CollectorName, Collector][]) {
    const key = collector.keyFromUrl(url);
    if (key) return { adapter, key };
  }
  return null;
}
