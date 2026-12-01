export type StoryType = "PHOTO" | "TEXT" | "DROP_PROMO" | "AUCTION_PROMO";

export interface StoryAuthor {
  id: string;
  name: string;
  shopName?: string | null;
  avatar?: string | null;
  isVerified?: boolean;
  isPremium?: boolean;
}

export interface StoryProductRef {
  id: string;
  title: string;
  price: number;
  images: string[];
  category?: string;
  brand?: string | null;
  size?: string | null;
  condition?: string;
  status?: string;
  availabilityStatus?: string;
  sellerId?: string;
}

export interface StoryAuctionRef {
  id: string;
  status: string;
  startPrice: number;
  currentBid: number;
  minIncrement: number;
  startTime: string;
  endTime: string;
  sellerId?: string;
  _count?: { bids: number };
  product?: {
    id: string;
    title: string;
    price: number;
    images: string[];
    category?: string;
    sellerId?: string;
  } | null;
}

export interface StoryItem {
  id: string;
  authorId: string;
  storyType: StoryType;
  caption?: string | null;
  sublabel?: string | null;
  mediaUrl?: string | null;
  backgroundStyle?: string | null;
  productId?: string | null;
  auctionId?: string | null;
  ctaText?: string | null;
  ctaHref?: string | null;
  expiresAt: string;
  createdAt: string;
  author: StoryAuthor;
  product?: StoryProductRef | null;
  auction?: StoryAuctionRef | null;
  viewsCount: number;
  reactionsCount: number;
  repliesCount: number;
  reactionCounts: Record<string, number>;
  myReaction: string | null;
  viewedByMe: boolean;
  canManage: boolean;
}

export interface StoryAuthorGroup {
  authorId: string;
  author: StoryAuthor;
  isOwnGroup: boolean;
  hasUnviewed: boolean;
  hasLiveAuction: boolean;
  hasDropPromo: boolean;
  latestAt: string;
  stories: StoryItem[];
}

export interface StoryInsightViewer {
  id: string;
  name: string;
  avatar?: string | null;
  viewedAt: string;
  emoji?: string | null;
}

export interface StoryInsightReply {
  id: string;
  message: string;
  createdAt: string;
  sender: {
    id: string;
    name: string;
    avatar?: string | null;
  };
}

export const STORY_REACTION_EMOJIS = ["❤️", "🔥", "👏", "😮", "💎"] as const;

export const TEXT_STORY_THEMES: Array<{
  id: string;
  label: string;
  gradient: string;
  textColor: string;
}> = [
  {
    id: "terracotta",
    label: "Terracotta",
    gradient: "linear-gradient(145deg, #b65a3c 0%, #974226 55%, #5c2513 100%)",
    textColor: "#ffffff",
  },
  {
    id: "espresso",
    label: "Espresso",
    gradient: "linear-gradient(145deg, #5d4537 0%, #3a2a21 55%, #1d1511 100%)",
    textColor: "#fff8f5",
  },
  {
    id: "forest",
    label: "Archive Olive",
    gradient: "linear-gradient(145deg, #556138 0%, #394225 60%, #1f2514 100%)",
    textColor: "#f7f4f0",
  },
  {
    id: "obsidian",
    label: "Obsidian",
    gradient: "linear-gradient(145deg, #2d2926 0%, #1a1715 65%, #0d0b0a 100%)",
    textColor: "#ffffff",
  },
  {
    id: "blush",
    label: "Warm Cream",
    gradient: "linear-gradient(145deg, #f3dfd1 0%, #e4c2ac 60%, #c89678 100%)",
    textColor: "#231a11",
  },
];

export const PRESET_STORY_IMAGES = [
  "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=700&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=700&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?w=700&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=700&h=1100&fit=crop",
  "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=700&h=1100&fit=crop",
];

export function getInitials(label?: string | null): string {
  const words = (label || "RW").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "RW";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function getTextTheme(themeId?: string | null) {
  return (
    TEXT_STORY_THEMES.find((t) => t.id === themeId) || TEXT_STORY_THEMES[0]
  );
}

export function formatRelativeStoryTime(dateIso: string): string {
  const diffMs = Date.now() - new Date(dateIso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Vừa xong";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return "1 ngày trước";
}

export function formatAuctionRemainingShort(endIso: string): string {
  const diff = new Date(endIso).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return "Sắp kết thúc";
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(mins / 60);
  if (hours >= 24) return `Còn ${Math.floor(hours / 24)} ngày`;
  if (hours > 0) return `Còn ${hours}g ${mins % 60}p`;
  return `Còn ${Math.max(1, mins)} phút`;
}
