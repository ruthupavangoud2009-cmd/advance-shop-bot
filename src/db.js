const { createClient } = require("@supabase/supabase-js");
const {
  DEFAULT_PAYMENTS,
  DEFAULT_CATEGORIES,
  DEFAULT_SERVICES,
  SHOP_NAME,
  SHOP_BANNER_URL,
} = require("./config");

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn(
    "[ormo-db] WARNING: SUPABASE_URL or SUPABASE_KEY is not set. Database calls will fail until configured in Kyoka Ecosystem."
  );
}

const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } })
  : null;

function requireDb() {
  if (!supabase) {
    throw new Error("Supabase is not configured. Set SUPABASE_URL and SUPABASE_KEY.");
  }
  return supabase;
}

async function getConfig(guildId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_config")
    .select("*")
    .eq("guild_id", guildId)
    .maybeSingle();

  if (error) throw error;
  if (data) return data;

  const fresh = {
    guild_id: guildId,
    shop_name: SHOP_NAME,
    banner_url: SHOP_BANNER_URL || "",
    payments_text: DEFAULT_PAYMENTS,
    ticket_counter: 0,
    custom_emojis: {},
  };

  const { data: created, error: insertErr } = await db
    .from("ormo_config")
    .insert(fresh)
    .select()
    .single();
  if (insertErr) throw insertErr;
  return created;
}

async function updateConfig(guildId, patch) {
  const db = requireDb();
  await getConfig(guildId);
  const { data, error } = await db
    .from("ormo_config")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("guild_id", guildId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function nextTicketNumber(guildId) {
  const cfg = await getConfig(guildId);
  const next = (cfg.ticket_counter || 0) + 1;
  await updateConfig(guildId, { ticket_counter: next });
  return next;
}

async function ensureSeededCatalog(guildId) {
  const db = requireDb();
  const { count, error } = await db
    .from("ormo_categories")
    .select("id", { count: "exact", head: true })
    .eq("guild_id", guildId);
  if (error) throw error;
  if ((count || 0) > 0) return false;

  await db
    .from("ormo_categories")
    .insert(DEFAULT_CATEGORIES.map((c) => ({ ...c, guild_id: guildId })));
  await db
    .from("ormo_services")
    .insert(DEFAULT_SERVICES.map((s) => ({ ...s, guild_id: guildId })));
  return true;
}

async function getCategories(guildId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_categories")
    .select("*")
    .eq("guild_id", guildId)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return data || [];
}

async function addCategory(guildId, { slug, name, emoji = "💙", description = "" }) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_categories")
    .upsert({ guild_id: guildId, slug, name, emoji, description }, { onConflict: "guild_id,slug" })
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function removeCategory(guildId, slug) {
  const db = requireDb();
  const { error } = await db
    .from("ormo_categories")
    .delete()
    .eq("guild_id", guildId)
    .eq("slug", slug);
  if (error) throw error;
}

async function getServices(guildId, categorySlug = null) {
  const db = requireDb();
  let query = db
    .from("ormo_services")
    .select("*")
    .eq("guild_id", guildId)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (categorySlug && categorySlug !== "all") {
    query = query.eq("category_slug", categorySlug);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function getServiceById(guildId, id) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_services")
    .select("*")
    .eq("guild_id", guildId)
    .eq("id", Number(id))
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function addService(guildId, payload) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_services")
    .insert({ guild_id: guildId, ...payload })
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function updateService(guildId, id, patch) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_services")
    .update(patch)
    .eq("guild_id", guildId)
    .eq("id", Number(id))
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function removeService(guildId, id) {
  const db = requireDb();
  const { error } = await db
    .from("ormo_services")
    .delete()
    .eq("guild_id", guildId)
    .eq("id", Number(id));
  if (error) throw error;
}

async function createTicketRecord(payload) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_tickets")
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function getTicketByChannel(channelId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_tickets")
    .select("*")
    .eq("channel_id", channelId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function updateTicket(channelId, patch) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_tickets")
    .update(patch)
    .eq("channel_id", channelId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function getUserTickets(guildId, userId, onlyActive = false) {
  const db = requireDb();
  let query = db
    .from("ormo_tickets")
    .select("*")
    .eq("guild_id", guildId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(10);
  if (onlyActive) query = query.neq("status", "closed");
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function createOrder(payload) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_orders")
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function updateOrder(guildId, orderId, patch) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_orders")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("guild_id", guildId)
    .eq("id", Number(orderId))
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function getUserOrders(guildId, userId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_orders")
    .select("*")
    .eq("guild_id", guildId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return data || [];
}

async function getShopStats(guildId) {
  const db = requireDb();
  const [tickets, orders, vouches, services] = await Promise.all([
    db.from("ormo_tickets").select("status", { count: "exact" }).eq("guild_id", guildId),
    db.from("ormo_orders").select("status", { count: "exact" }).eq("guild_id", guildId),
    db.from("ormo_vouches").select("rating").eq("guild_id", guildId),
    db.from("ormo_services").select("in_stock").eq("guild_id", guildId),
  ]);
  const vList = vouches.data || [];
  const avgRating = vList.length
    ? (vList.reduce((a, b) => a + b.rating, 0) / vList.length).toFixed(2)
    : "0.00";
  return {
    totalTickets: tickets.count || 0,
    openTickets: (tickets.data || []).filter((t) => t.status !== "closed").length,
    totalOrders: orders.count || 0,
    deliveredOrders: (orders.data || []).filter((o) => o.status === "delivered").length,
    totalVouches: vList.length,
    avgRating,
    totalServices: (services.data || []).length,
    inStockServices: (services.data || []).filter((s) => s.in_stock).length,
  };
}

async function castLegitVote(guildId, userId, vote) {
  const db = requireDb();
  const { error } = await db
    .from("ormo_legit_votes")
    .upsert(
      { guild_id: guildId, user_id: userId, vote, voted_at: new Date().toISOString() },
      { onConflict: "guild_id,user_id" }
    );
  if (error) throw error;
  return getLegitStats(guildId);
}

async function getLegitStats(guildId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_legit_votes")
    .select("vote")
    .eq("guild_id", guildId);
  if (error) throw error;
  const rows = data || [];
  const yes = rows.filter((r) => r.vote === "yes").length;
  const no = rows.filter((r) => r.vote === "no").length;
  const total = yes + no;
  const pct = total ? Math.round((yes / total) * 100) : 100;
  return { yes, no, total, pct };
}

async function getLegitVotes(guildId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_legit_votes")
    .select("user_id, vote, voted_at")
    .eq("guild_id", guildId)
    .order("voted_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function removeLegitVote(guildId, userId) {
  const db = requireDb();
  const { error } = await db
    .from("ormo_legit_votes")
    .delete()
    .eq("guild_id", guildId)
    .eq("user_id", userId);
  if (error) throw error;
  return getLegitStats(guildId);
}

async function addVouch(payload) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_vouches")
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function setSticky(guildId, channelId, content, updatedBy, lastMessageId = null) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_stickies")
    .upsert(
      {
        channel_id: channelId,
        guild_id: guildId,
        content,
        last_message_id: lastMessageId,
        updated_by: updatedBy,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "channel_id" }
    )
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function updateStickyMessageId(channelId, lastMessageId) {
  const db = requireDb();
  await db
    .from("ormo_stickies")
    .update({ last_message_id: lastMessageId })
    .eq("channel_id", channelId);
}

async function getSticky(channelId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_stickies")
    .select("*")
    .eq("channel_id", channelId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function getAllStickies(guildId = null) {
  const db = requireDb();
  let query = db.from("ormo_stickies").select("*");
  if (guildId) query = query.eq("guild_id", guildId);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

async function removeSticky(channelId) {
  const db = requireDb();
  const { error } = await db.from("ormo_stickies").delete().eq("channel_id", channelId);
  if (error) throw error;
}

async function addWarning(guildId, userId, moderatorId, reason) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_warnings")
    .insert({ guild_id: guildId, user_id: userId, moderator_id: moderatorId, reason })
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function getWarnings(guildId, userId) {
  const db = requireDb();
  const { data, error } = await db
    .from("ormo_warnings")
    .select("*")
    .eq("guild_id", guildId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(15);
  if (error) throw error;
  return data || [];
}

async function clearWarnings(guildId, userId) {
  const db = requireDb();
  const { error } = await db
    .from("ormo_warnings")
    .delete()
    .eq("guild_id", guildId)
    .eq("user_id", userId);
  if (error) throw error;
}

module.exports = {
  supabase,
  getConfig,
  updateConfig,
  nextTicketNumber,
  ensureSeededCatalog,
  getCategories,
  addCategory,
  removeCategory,
  getServices,
  getServiceById,
  addService,
  updateService,
  removeService,
  createTicketRecord,
  getTicketByChannel,
  updateTicket,
  getUserTickets,
  createOrder,
  updateOrder,
  getUserOrders,
  getShopStats,
  castLegitVote,
  getLegitStats,
  getLegitVotes,
  removeLegitVote,
  addVouch,
  setSticky,
  updateStickyMessageId,
  getSticky,
  getAllStickies,
  removeSticky,
  addWarning,
  getWarnings,
  clearWarnings,
};
