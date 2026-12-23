require("dotenv").config();

const COLORS = {
  PRIMARY: 0x9b59b6, // Ormo signature purple
  ACCENT: 0xa855f7,
  SUCCESS: 0x22c55e,
  DANGER: 0xef4444,
  WARNING: 0xf59e0b,
  INFO: 0x3b82f6,
  DARK: 0x1e1b2e,
};

// Default emoji registry.
// Admins can override ANY key with animated custom Discord emojis
// like `<a:crown:123456789012345678>` using `/emojis set`.
const DEFAULT_EMOJIS = {
  spark: "⚡",
  sparkles: "✨",
  diamond: "◈",
  bag: "🛍️",
  cart: "🛒",
  money: "💰",
  box: "📦",
  card: "💳",
  crypto: "🪙",
  alarm: "🚨",
  bell: "🔔",
  crown: "👑",
  check: "✅",
  cross: "🚫",
  shield: "🛡️",
  ticket: "🎫",
  lock: "🔒",
  unlock: "🔓",
  star: "⭐",
  fire: "🔥",
  rocket: "🚀",
  nitro: "💜",
  vpn: "🌐",
  heart: "💙",
  user: "👤",
  claim: "✋",
  close: "🗑️",
  transcript: "📄",
  rename: "✏️",
  paid: "💸",
  deliver: "📬",
  stats: "📊",
  dot: "•",
  arrow: "▸",
  yes: "✅",
  no: "❌",
};

const DEFAULT_PAYMENTS = "PayPal (F&F) • Crypto (LTC / USDT / BTC) • Card / UPI";

const DEFAULT_AGED_ACCS = [
  { year: "2015", price: "$50.50" },
  { year: "2016", price: "$7.50" },
  { year: "2017", price: "$3.25" },
  { year: "2018", price: "$2.40" },
  { year: "2019", price: "$1.95" },
  { year: "2020", price: "$1.30" },
  { year: "2021", price: "$1.10" },
  { year: "2022", price: "$1.05" },
  { year: "2023", price: "$1.00" },
  { year: "2024", price: "$0.94" },
  { year: "2025", price: "$0.87" },
];

const DEFAULT_CATEGORIES = [
  {
    slug: "blox-fruits",
    name: "BUYING BLOX FRUITS",
    emoji: "💙",
    description: "Filter by BUYING BLOX FRUITS",
    sort_order: 1,
  },
  {
    slug: "discord-nitro",
    name: "Discord Nitro",
    emoji: "💜",
    description: "Filter by Discord Nitro",
    sort_order: 2,
  },
  {
    slug: "vpn",
    name: "VPN",
    emoji: "🌐",
    description: "Filter by VPN",
    sort_order: 3,
  },
  {
    slug: "aged-accs",
    name: "Aged Accounts",
    emoji: "🔥",
    description: "FA Aged Discord Accounts (2015–2025)",
    sort_order: 4,
  },
];

const DEFAULT_SERVICES = [
  { category_slug: "blox-fruits", name: "Kitsune", price_label: "$1.50", price_num: 1.5, description: "Blox Fruits — Kitsune", emoji: "🦊", in_stock: true, sort_order: 1 },
  { category_slug: "blox-fruits", name: "Frustration Pain", price_label: "$1.50", price_num: 1.5, description: "Blox Fruits — Frustration Pain", emoji: "🔥", in_stock: true, sort_order: 2 },
  { category_slug: "blox-fruits", name: "Magnet", price_label: "$1.00", price_num: 1.0, description: "Blox Fruits — Magnet", emoji: "💙", in_stock: true, sort_order: 3 },
  { category_slug: "blox-fruits", name: "Starlight Gravity", price_label: "$1.75", price_num: 1.75, description: "Blox Fruits — Starlight Gravity", emoji: "✨", in_stock: true, sort_order: 4 },
  { category_slug: "blox-fruits", name: "Green Lightning", price_label: "$0.50", price_num: 0.5, description: "Blox Fruits — Green Lightning", emoji: "⚡", in_stock: true, sort_order: 5 },
  { category_slug: "discord-nitro", name: "Nitro Boost (NB)", price_label: "$3.50 – $4.00", price_num: 3.5, description: "Discord Nitro Boost ($3.50 – $4.00)", emoji: "💜", in_stock: true, sort_order: 6 },
  { category_slug: "discord-nitro", name: "Nitro Basic", price_label: "$1.00 – $2.00", price_num: 1.0, description: "Discord Nitro Basic ($1.00 – $2.00)", emoji: "💎", in_stock: true, sort_order: 7 },
  { category_slug: "discord-nitro", name: "3 Month Nitro ID", price_label: "$0.60/ea", price_num: 0.6, description: "3 Month Nitro ID ($0.60/ea)", emoji: "🟣", in_stock: false, sort_order: 8 },
  { category_slug: "discord-nitro", name: "1 Month Nitro ID", price_label: "$0.34/ea", price_num: 0.34, description: "1 Month Nitro ID ($0.34/ea)", emoji: "🟣", in_stock: true, sort_order: 9 },
  { category_slug: "discord-nitro", name: "Nitro IDs 1M", price_label: "$0.33", price_num: 0.33, description: "Discord Nitro ID 1 Month", emoji: "🎁", in_stock: true, sort_order: 10 },
  { category_slug: "discord-nitro", name: "Nitro ID 3M", price_label: "$0.70", price_num: 0.7, description: "Discord Nitro ID 3 Months", emoji: "🎁", in_stock: true, sort_order: 11 },
  { category_slug: "discord-nitro", name: "Nitro Trial ID 1 Month", price_label: "$0.32", price_num: 0.32, description: "Nitro Trial ID 1 Month", emoji: "🎁", in_stock: true, sort_order: 12 },
  { category_slug: "discord-nitro", name: "Nitro Trial ID 1M [NFA]", price_label: "$0.25", price_num: 0.25, description: "Nitro Trial ID 1M [NFA]", emoji: "🎁", in_stock: true, sort_order: 13 },
  { category_slug: "discord-nitro", name: "Nitro ID 2 Weeks", price_label: "$0.25", price_num: 0.25, description: "Nitro ID 2 Weeks", emoji: "🎁", in_stock: true, sort_order: 14 },
  { category_slug: "vpn", name: "NordVPN Premium", price_label: "$2.00", price_num: 2.0, description: "NordVPN Premium Account", emoji: "🌐", in_stock: true, sort_order: 15 },
];

function getEmoji(config, key) {
  const custom = config?.custom_emojis?.[key];
  if (custom && typeof custom === "string" && custom.trim()) return custom.trim();
  return DEFAULT_EMOJIS[key] || "";
}

function getOwnerIds() {
  const raw = [process.env.OWNER_ID, process.env.OWNER_IDS, process.env.ADMIN_IDS]
    .filter(Boolean)
    .join(",");
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function isOwner(userId) {
  return getOwnerIds().has(userId);
}

function isStaff(member, config) {
  if (!member) return false;
  if (isOwner(member.id)) return true;
  if (member.permissions?.has("Administrator")) return true;
  if (member.permissions?.has("ManageGuild")) return true;
  if (config?.staff_role_id && member.roles?.cache?.has(config.staff_role_id)) return true;
  return false;
}

module.exports = {
  COLORS,
  DEFAULT_EMOJIS,
  DEFAULT_PAYMENTS,
  DEFAULT_AGED_ACCS,
  DEFAULT_CATEGORIES,
  DEFAULT_SERVICES,
  SHOP_NAME: process.env.SHOP_NAME || "ORMO SHOP",
  SHOP_FOOTER: process.env.SHOP_FOOTER || "Ormo Shop • Custom Orders & Digital Services",
  SHOP_BANNER_URL: process.env.SHOP_BANNER_URL || "",
  PORT: Number(process.env.PORT || 10014),
  getEmoji,
  isOwner,
  isStaff,
};
