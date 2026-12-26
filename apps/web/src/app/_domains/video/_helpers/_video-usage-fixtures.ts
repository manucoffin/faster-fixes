import type { VideoUsage } from "./format-video-usage";

export const MB = 1_000_000;
export const GB = 1_000_000_000;

export const free: VideoUsage = {
  plan: "free",
  videoCount: 0,
  videoLimit: 1,
  usedBytes: 0,
  budgetBytes: 500 * MB,
  fileSizeCapBytes: 500 * MB,
};

export const pro: VideoUsage = {
  plan: "pro",
  videoCount: 6,
  videoLimit: null,
  usedBytes: 4_230_000_000,
  budgetBytes: 20 * GB,
  fileSizeCapBytes: 2 * GB,
};
