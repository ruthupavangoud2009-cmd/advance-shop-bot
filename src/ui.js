const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  UserSelectMenuBuilder,
} = require("discord.js");
const {
  COLORS,
  DEFAULT_AGED_ACCS,
  DEFAULT_PAYMENTS,
  SHOP_FOOTER,
  getEmoji,
} = require("./config");

function v2Payload(components, extraFlags = 0) {
  return {
    components: Array.isArray(components) ? components : [components],
    flags: MessageFlags.IsComponentsV2 | extraFlags,
  };
}

function v2Ephemeral(components) {
  return v2Payload(components, MessageFlags.Ephemeral);
}

function addBannerIfPresent(container, config) {
  const url = config?.banner_url?.trim();
  if (url && /^https?:\/\//i.test(url)) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(url))
    );
  }
}

function buildNotice(title, body, color = COLORS.PRIMARY, footer = SHOP_FOOTER) {
  const c = new ContainerBuilder()
    .setAccentColor(color)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${title}\n${body}`))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${footer}`));
  return c;
}

function buildTicketPanel(config) {
  const e = (k) => getEmoji(config, k);
  const shopName = config?.shop_name || "ORMO SHOP";
  const payments = config?.payments_text || DEFAULT_PAYMENTS;

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("diamond")} ${shopName} • DIGITAL MARKETPLACE ${e("diamond")}\n` +
          `${e("spark")} Welcome to **${shopName}**. Every order opens a **private auto-named ticket channel** directly with our team.\n\n` +
          `${e("money")} **Browse Services** — View our catalog & start an instant order\n` +
          `${e("sparkles")} **Custom Order** — Request a custom build, quote, or bundle\n` +
          `${e("box")} **My Orders** — Check status and links for your active orders`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `**${e("card")} Payment Process**\n` +
          `${e("crypto")} Accepted: ${payments}\n` +
          `${e("alarm")} Wait for staff to confirm the final price and share payment details inside your ticket before sending funds.`
      )
    );

  addBannerIfPresent(container, config);

  container
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ormo:browse")
          .setLabel("Browse Services")
          .setEmoji("💰")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("ormo:custom_order")
          .setLabel("Custom Order")
          .setEmoji("✨")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("ormo:my_orders")
          .setLabel("My Orders")
          .setEmoji("📦")
          .setStyle(ButtonStyle.Secondary)
      )
    )
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER}`));

  return container;
}

function buildCatalogPanel(config, categories, services, selectedCategory = "all") {
  const e = (k) => getEmoji(config, k);
  const shopName = config?.shop_name || "ORMO SHOP";

  const filtered =
    selectedCategory === "all"
      ? services
      : services.filter((s) => s.category_slug === selectedCategory);

  const grouped = new Map();
  for (const s of filtered) {
    if (!grouped.has(s.category_slug)) grouped.set(s.category_slug, []);
    grouped.get(s.category_slug).push(s);
  }

  let listText = "";
  if (filtered.length === 0) {
    listText = "_No services found in this category yet. Staff can add items with `/service add`._";
  } else {
    for (const [slug, items] of grouped.entries()) {
      const cat = categories.find((c) => c.slug === slug);
      const catTitle = cat ? `${cat.emoji || "💙"} **${cat.name}**` : `**${slug}**`;
      listText += `${catTitle}\n`;
      for (const item of items.slice(0, 12)) {
        const status = item.in_stock ? "" : " • 🔴 **Out of stock**";
        listText += `> ${item.emoji || e("dot")} **${item.name}** — ${item.price_label}${status}\n`;
      }
      listText += "\n";
    }
  }

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("cart")} ${shopName} — AUTO-BUY & SERVICE CATALOG\n` +
          `${e("sparkles")} Filter by category or pick any service below to open an instant order ticket.\n\n` +
          listText.trim()
      )
    );

  // Category filter select menu (max 25 options)
  const catOptions = [
    {
      label: "All Categories",
      description: `View every active ${shopName} service`,
      value: "all",
      default: selectedCategory === "all",
    },
    ...categories.slice(0, 24).map((c) => ({
      label: c.name.slice(0, 100),
      description: (c.description || `Filter by ${c.name}`).slice(0, 100),
      value: c.slug.slice(0, 100),
      default: selectedCategory === c.slug,
    })),
  ];

  container
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("ormo:catalog_filter")
          .setPlaceholder("Filter by category...")
          .addOptions(catOptions)
      )
    );

  // Service order select menu (max 25 options)
  if (filtered.length > 0) {
    const svcOptions = filtered.slice(0, 25).map((s) => ({
      label: `${s.name} (${s.price_label})`.slice(0, 100),
      description: `${s.description || s.name}${s.in_stock ? "" : " — Status: 🔴 Out of stock"}`.slice(
        0,
        100
      ),
      value: String(s.id),
    }));

    container.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("ormo:catalog_buy")
          .setPlaceholder("🛒 Select a service to order...")
          .addOptions(svcOptions)
      )
    );
  }

  container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Auto-Buy Catalog`)
  );

  return container;
}

function buildAgedAccsPanel(config) {
  const e = (k) => getEmoji(config, k);
  const lines = DEFAULT_AGED_ACCS.map((a) => `> **${a.year}** — \`${a.price}\``).join("\n");

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("fire")} FA AGED ACCOUNTS — PRICE LIST\n` +
          `${lines}\n\n` +
          `${e("crown")} **Cheapest in the Market** • Full Access (FA) with Warranty`
      )
    );

  addBannerIfPresent(container, config);

  container
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ormo:order_aged")
          .setLabel("Order Aged Account")
          .setEmoji("🔥")
          .setStyle(ButtonStyle.Primary)
      )
    )
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER}`));

  return container;
}

function buildAutoRolePanel(config) {
  const e = (k) => getEmoji(config, k);
  const shopName = config?.shop_name || "ORMO SHOP";
  const roleMention = config?.restock_role_id ? `<@&${config.restock_role_id}>` : "**@Restock**";

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `-# ${shopName} • AUTOROLE\n` +
          `### ${e("bell")} ${shopName} — RESTOCK PING ROLE\n` +
          `${e("sparkles")} Want to be notified when fresh stock drops in **${shopName}**?\n\n` +
          `${e("box")} Click the button below to toggle the ${roleMention} role!\n` +
          `> Click again anytime to remove the role.`
      )
    );

  addBannerIfPresent(container, config);

  container
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ormo:toggle_restock_role")
          .setLabel("Toggle Restock Ping")
          .setEmoji("📦")
          .setStyle(ButtonStyle.Primary)
      )
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Self-Assign Role`)
    );

  return container;
}

function buildRefundPolicyPanel(config) {
  const e = (k) => getEmoji(config, k);
  const shopName = config?.shop_name || "ORMO SHOP";

  return new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("card")} ${shopName} — REFUND & REPLACEMENT POLICY\n` +
          `${e("shield")} Please read our fair refund & replacement policy before ordering:\n\n` +
          `${e("check")} **Eligible for Refund / Replacement:**\n` +
          `> If we cannot deliver your item or service within the agreed timeframe.\n` +
          `> If a **Full Warranty (FW)** service drops before expiry, we replace/re-boost it free of charge.\n\n` +
          `${e("cross")} **Not Eligible:**\n` +
          `> Digital items (Nitro IDs, delivered members/boosts) or completed custom work cannot be refunded once delivered.\n` +
          `> Custom bot/server work already in progress is non-refundable once development begins.\n` +
          `> Chargebacks or payment disputes without opening a support ticket will result in a permanent server ban.`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER}`));
}

function buildLegitPanel(config, stats = { yes: 0, no: 0, total: 0, pct: 100 }) {
  const e = (k) => getEmoji(config, k);
  const shopName = config?.shop_name || "ORMO SHOP";

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `-# ${shopName} • LEGIT CHECK\n` +
          `### ARE WE LEGIT?\n` +
          `${e("sparkles")} Have you bought from or traded with **${shopName}**? Leave your vote using the buttons below.\n` +
          `${e("alarm")} **Notice:** Voting **No** without valid proof in a ticket will result in a **ban**.\n\n` +
          `${e("yes")} **Yes — Legit**\n**${stats.yes}** votes\n\n` +
          `${e("no")} **No — Not Legit**\n**${stats.no}** votes\n\n` +
          `${e("crown")} **Trust Rating**\n**${stats.pct}%** (${stats.total} total)`
      )
    );

  addBannerIfPresent(container, config);

  container
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ormo:legit_yes")
          .setLabel(`Yes, we are legit (${stats.yes})`)
          .setEmoji("✅")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("ormo:legit_no")
          .setLabel(`No, we are not (${stats.no})`)
          .setEmoji("🚫")
          .setStyle(ButtonStyle.Danger)
      )
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Legit Check`)
    );

  return container;
}

function buildRestockAlert(config, { item, amount, price, note }) {
  const e = (k) => getEmoji(config, k);
  const shopName = config?.shop_name || "ORMO SHOP";

  return new ContainerBuilder()
    .setAccentColor(COLORS.SUCCESS)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("bell")} ${shopName} — FRESH RESTOCK!\n` +
          `${e("box")} **Item:** ${item}\n` +
          `${e("fire")} **Stock Added:** ${amount}\n` +
          `${e("money")} **Price:** ${price}` +
          (note ? `\n> ${note}` : "")
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ormo:browse")
          .setLabel("Buy Now")
          .setEmoji("🛒")
          .setStyle(ButtonStyle.Success)
      )
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Restock Alert`)
    );
}

function buildTicketWelcome(config, ticket, user) {
  const e = (k) => getEmoji(config, k);
  const payments = config?.payments_text || DEFAULT_PAYMENTS;
  const num = String(ticket.ticket_number).padStart(3, "0");

  return new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("ticket")} TICKET #${num} • ${ticket.ticket_type.toUpperCase()}\n` +
          `${e("user")} **Customer:** <@${user.id}> (\`${user.username}\`)\n` +
          `${e("cart")} **Service:** ${ticket.service_name || "Custom / General Inquiry"}\n` +
          `${e("stats")} **Status:** \`${ticket.status.toUpperCase()}\`` +
          (ticket.details ? `\n\n**Details:**\n> ${ticket.details}` : "")
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `${e("card")} **Accepted Payments:** ${payments}\n` +
          `${e("alarm")} Please wait for staff to claim your ticket and confirm the total before sending payment.`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ormo:t_claim")
          .setLabel("Claim")
          .setEmoji("✋")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("ormo:t_paid")
          .setLabel("Mark Paid")
          .setEmoji("💸")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("ormo:t_deliver")
          .setLabel("Deliver")
          .setEmoji("📬")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("ormo:t_transcript")
          .setLabel("Transcript")
          .setEmoji("📄")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("ormo:t_close")
          .setLabel("Close")
          .setEmoji("🗑️")
          .setStyle(ButtonStyle.Danger)
      )
    )
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Ticket #${num}`));
}

function buildMyOrdersPanel(config, tickets, orders) {
  const e = (k) => getEmoji(config, k);
  const tText =
    tickets.length === 0
      ? "_No tickets yet._"
      : tickets
          .slice(0, 6)
          .map(
            (t) =>
              `> \`#${String(t.ticket_number).padStart(3, "0")}\` <#${t.channel_id}> — **${t.service_name || t.ticket_type}** (\`${t.status}\`)`
          )
          .join("\n");

  const oText =
    orders.length === 0
      ? "_No orders recorded yet._"
      : orders
          .slice(0, 6)
          .map((o) => `> \`#${o.id}\` **${o.service_name}** (${o.price_label || "N/A"}) — \`${o.status}\``)
          .join("\n");

  return new ContainerBuilder()
    .setAccentColor(COLORS.INFO)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("box")} YOUR TICKETS & ORDERS\n\n` +
          `**Active & Recent Tickets**\n${tText}\n\n` +
          `**Recent Orders**\n${oText}`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER}`));
}

function buildVouchCard(config, vouch, user) {
  const e = (k) => getEmoji(config, k);
  const stars = "⭐".repeat(Math.max(1, Math.min(5, vouch.rating)));

  return new ContainerBuilder()
    .setAccentColor(COLORS.SUCCESS)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("check")} NEW VOUCH #${vouch.id}\n` +
          `${e("user")} **Buyer:** <@${user.id}>\n` +
          `${e("cart")} **Item:** ${vouch.item}\n` +
          `**Rating:** ${stars} (${vouch.rating}/5)\n` +
          `> "${vouch.comment}"`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Verified Vouch`));
}

function buildStatsPanel(config, stats) {
  const e = (k) => getEmoji(config, k);
  return new ContainerBuilder()
    .setAccentColor(COLORS.ACCENT)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("stats")} ${config?.shop_name || "ORMO SHOP"} — LIVE STATS\n\n` +
          `${e("ticket")} **Tickets:** ${stats.openTickets} open / ${stats.totalTickets} total\n` +
          `${e("box")} **Orders:** ${stats.deliveredOrders} delivered / ${stats.totalOrders} total\n` +
          `${e("cart")} **Services:** ${stats.inStockServices} in stock / ${stats.totalServices} total\n` +
          `${e("star")} **Vouches:** ${stats.totalVouches} (avg **${stats.avgRating}/5**)`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER}`));
}

function buildHelpPanel(config) {
  const e = (k) => getEmoji(config, k);
  return new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### ${e("crown")} ORMO SHOP MANAGER — COMMAND GUIDE\n\n` +
          `**${e("cart")} Customer Commands**\n` +
          `> \`/buy\` — Open the interactive Auto-Buy catalog\n` +
          `> \`/vouch\` — Leave a vouch with star rating\n` +
          `> \`/legit\` — View live legit check trust rating\n` +
          `> \`/order list\` — View your recent orders & tickets\n` +
          `> \`/help\` — Show this command guide\n\n` +
          `**${e("shield")} Staff & Admin Commands**\n` +
          `> \`/setup\` — Post Ticket, Catalog, Aged Accs, Roles, Refund, Legit panels & configure roles/channels\n` +
          `> \`/service\` — Add, edit, remove, toggle stock, or list catalog services\n` +
          `> \`/category\` — Add, remove, or list catalog categories\n` +
          `> \`/restock\` — Announce a restock and ping the Restock role\n` +
          `> \`/ticket\` — Claim, rename, add/remove user, transcript, or close a ticket\n` +
          `> \`/order stats\` — View live shop revenue/ticket/vouch stats\n` +
          `> \`/emojis\` — View or override emojis with animated custom emojis\n` +
          `> \`/say\` — Send a normal message as the bot\n` +
          `> \`/sticky\` — Set/remove/list normal-message sticky notes\n` +
          `> \`/mod\` — Ban, unban, kick, timeout, purge, lock, unlock, slowmode, warn\n` +
          `> \`/announce\` • \`/dm\` • \`/role\` • \`/bot\` — Announcements, customer DMs, roles & bot info`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Components V2`));
}

function buildLegitAdminPanel(config, votes = []) {
  const yesVotes = votes.filter((v) => v.vote === "yes");
  const noVotes = votes.filter((v) => v.vote === "no");

  const yesLines = yesVotes.length
    ? yesVotes.slice(0, 25).map((v) => `<@${v.user_id}> (\`${v.user_id}\`)`).join("\n")
    : "_No Yes votes yet_";
  const noLines = noVotes.length
    ? noVotes.slice(0, 25).map((v) => `<@${v.user_id}> (\`${v.user_id}\`)`).join("\n")
    : "_No No votes yet_";

  const container = new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### 🛡️ LEGIT VOTES MANAGER\n\n` +
          `✅ **Voted Yes (${yesVotes.length})**\n${yesLines}\n\n` +
          `❌ **Voted No (${noVotes.length})**\n${noLines}`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

  if (votes.length > 0) {
    container.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("ormo:legit_admin_remove")
          .setPlaceholder("🗑️ Pick a member to remove their legit vote...")
          .addOptions(
            votes.slice(0, 25).map((v) => ({
              label: `${v.vote.toUpperCase()} — ${v.user_id}`,
              description: `Remove ${v.vote.toUpperCase()} vote for ${v.user_id}`,
              value: v.user_id,
            }))
          )
      )
    );
  }

  container
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder()
          .setCustomId("ormo:legit_admin_add_yes")
          .setPlaceholder("✔️ Pick a member to add a Yes vote...")
          .setMinValues(1)
          .setMaxValues(1)
      )
    )
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER}`));

  return container;
}

module.exports = {
  v2Payload,
  v2Ephemeral,
  buildNotice,
  buildTicketPanel,
  buildCatalogPanel,
  buildAgedAccsPanel,
  buildAutoRolePanel,
  buildRefundPolicyPanel,
  buildLegitPanel,
  buildLegitAdminPanel,
  buildRestockAlert,
  buildTicketWelcome,
  buildMyOrdersPanel,
  buildVouchCard,
  buildStatsPanel,
  buildHelpPanel,
};
