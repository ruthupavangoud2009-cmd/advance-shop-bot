const {
  AttachmentBuilder,
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
} = require("discord.js");
const { COLORS, DEFAULT_EMOJIS, isStaff } = require("./config");
const db = require("./db");
const {
  v2Payload,
  v2Ephemeral,
  buildNotice,
  buildTicketPanel,
  buildCatalogPanel,
  buildAgedAccsPanel,
  buildAutoRolePanel,
  buildRefundPolicyPanel,
  buildLegitPanel,
  buildRestockAlert,
  buildMyOrdersPanel,
  buildVouchCard,
  buildStatsPanel,
  buildHelpPanel,
} = require("./ui");
const { generateTranscript, logToChannel } = require("./handlers/interactions");

const commands = [
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Post Ormo Shop Components V2 panels or configure the bot (Admin)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName("ticket-panel").setDescription("Post the Ormo Shop Ticket panel"))
    .addSubcommand((s) => s.setName("catalog-panel").setDescription("Post the Auto-Buy Service Catalog panel"))
    .addSubcommand((s) => s.setName("aged-accs-panel").setDescription("Post the FA Aged Accounts price list panel"))
    .addSubcommand((s) => s.setName("restock-role-panel").setDescription("Post the Restock Ping autorole panel"))
    .addSubcommand((s) => s.setName("refund-policy-panel").setDescription("Post the Refund & Replacement policy panel"))
    .addSubcommand((s) => s.setName("legit-panel").setDescription("Post the Are We Legit? live poll panel"))
    .addSubcommand((s) =>
      s
        .setName("set-category")
        .setDescription("Set the category where auto-named tickets are created")
        .addChannelOption((o) =>
          o.setName("category").setDescription("Ticket category").addChannelTypes(ChannelType.GuildCategory).setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName("set-staff-role")
        .setDescription("Set the staff role pinged in new tickets")
        .addRoleOption((o) => o.setName("role").setDescription("Staff role").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("set-restock-role")
        .setDescription("Set the Restock Ping role")
        .addRoleOption((o) => o.setName("role").setDescription("Restock role").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("set-log-channel")
        .setDescription("Set the channel for ticket transcripts & logs")
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Log channel").addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName("set-vouch-channel")
        .setDescription("Set the channel where /vouch cards are posted")
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Vouch channel").addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName("set-restock-channel")
        .setDescription("Set the channel where /restock alerts are posted")
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Restock channel").addChannelTypes(ChannelType.GuildText).setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName("set-payments")
        .setDescription("Update accepted payment methods text")
        .addStringOption((o) => o.setName("text").setDescription("e.g. PayPal (F&F) • Crypto (LTC / USDT / BTC) • UPI").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("set-banner")
        .setDescription("Set the Ormo Shop banner image URL shown in panels")
        .addStringOption((o) => o.setName("url").setDescription("Direct image URL (https://...)").setRequired(true))
    ),

  new SlashCommandBuilder()
    .setName("service")
    .setDescription("Manage shop catalog services (Staff)")
    .addSubcommand((s) =>
      s
        .setName("add")
        .setDescription("Add a new service to the catalog")
        .addStringOption((o) => o.setName("category").setDescription("Category slug (e.g. discord-nitro)").setRequired(true))
        .addStringOption((o) => o.setName("name").setDescription("Service name").setRequired(true))
        .addStringOption((o) => o.setName("price").setDescription("Price label (e.g. $2.00)").setRequired(true))
        .addStringOption((o) => o.setName("description").setDescription("Short description").setRequired(false))
        .addStringOption((o) => o.setName("emoji").setDescription("Emoji (normal or animated)").setRequired(false))
    )
    .addSubcommand((s) =>
      s
        .setName("stock")
        .setDescription("Set a service in stock or out of stock")
        .addIntegerOption((o) => o.setName("id").setDescription("Service ID").setRequired(true))
        .addBooleanOption((o) => o.setName("in_stock").setDescription("In stock?").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("remove")
        .setDescription("Remove a service from the catalog")
        .addIntegerOption((o) => o.setName("id").setDescription("Service ID").setRequired(true))
    )
    .addSubcommand((s) => s.setName("list").setDescription("List all services with IDs")),

  new SlashCommandBuilder()
    .setName("category")
    .setDescription("Manage shop catalog categories (Staff)")
    .addSubcommand((s) =>
      s
        .setName("add")
        .setDescription("Add or update a category")
        .addStringOption((o) => o.setName("slug").setDescription("Slug (e.g. vpn)").setRequired(true))
        .addStringOption((o) => o.setName("name").setDescription("Display name").setRequired(true))
        .addStringOption((o) => o.setName("emoji").setDescription("Emoji").setRequired(false))
    )
    .addSubcommand((s) =>
      s
        .setName("remove")
        .setDescription("Remove a category")
        .addStringOption((o) => o.setName("slug").setDescription("Category slug").setRequired(true))
    )
    .addSubcommand((s) => s.setName("list").setDescription("List all categories")),

  new SlashCommandBuilder()
    .setName("restock")
    .setDescription("Announce a restock and ping the Restock role (Staff)")
    .addStringOption((o) => o.setName("item").setDescription("Item restocked").setRequired(true))
    .addStringOption((o) => o.setName("amount").setDescription("Quantity added (e.g. 25x)").setRequired(true))
    .addStringOption((o) => o.setName("price").setDescription("Price (e.g. $0.34/ea)").setRequired(true))
    .addStringOption((o) => o.setName("note").setDescription("Optional note").setRequired(false)),

  new SlashCommandBuilder()
    .setName("ticket")
    .setDescription("Manage the current ticket channel (Staff)")
    .addSubcommand((s) => s.setName("claim").setDescription("Claim this ticket"))
    .addSubcommand((s) =>
      s
        .setName("rename")
        .setDescription("Rename this ticket channel")
        .addStringOption((o) => o.setName("name").setDescription("New name").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("add")
        .setDescription("Add a user to this ticket")
        .addUserOption((o) => o.setName("user").setDescription("User to add").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("remove")
        .setDescription("Remove a user from this ticket")
        .addUserOption((o) => o.setName("user").setDescription("User to remove").setRequired(true))
    )
    .addSubcommand((s) => s.setName("transcript").setDescription("Generate a transcript of this ticket"))
    .addSubcommand((s) => s.setName("close").setDescription("Close this ticket and save transcript")),

  new SlashCommandBuilder()
    .setName("order")
    .setDescription("View orders and shop stats")
    .addSubcommand((s) => s.setName("list").setDescription("View your tickets & orders"))
    .addSubcommand((s) => s.setName("stats").setDescription("View live Ormo Shop stats (Staff)")),

  new SlashCommandBuilder()
    .setName("vouch")
    .setDescription("Submit a vouch for Ormo Shop")
    .addIntegerOption((o) =>
      o.setName("rating").setDescription("Rating from 1 to 5").setMinValue(1).setMaxValue(5).setRequired(true)
    )
    .addStringOption((o) => o.setName("item").setDescription("What did you buy?").setRequired(true))
    .addStringOption((o) => o.setName("comment").setDescription("Your feedback").setRequired(true)),

  new SlashCommandBuilder().setName("buy").setDescription("Open the interactive Auto-Buy catalog"),
  new SlashCommandBuilder().setName("legit").setDescription("Show the live Are We Legit? trust rating"),
  new SlashCommandBuilder().setName("help").setDescription("Show the Ormo Shop Manager command guide"),

  new SlashCommandBuilder()
    .setName("emojis")
    .setDescription("Customize bot emojis with animated Discord emojis (Staff)")
    .addSubcommand((s) => s.setName("list").setDescription("List all emoji keys and current values"))
    .addSubcommand((s) =>
      s
        .setName("set")
        .setDescription("Override an emoji key with a custom/animated emoji")
        .addStringOption((o) => o.setName("key").setDescription("Emoji key (e.g. crown, spark, cart)").setRequired(true))
        .addStringOption((o) => o.setName("emoji").setDescription("e.g. <a:crown:1234567890>").setRequired(true))
    ),

  new SlashCommandBuilder()
    .setName("say")
    .setDescription("Send a normal message as the bot (NOT Components V2) (Staff)")
    .addStringOption((o) => o.setName("message").setDescription("Message text to send").setRequired(true))
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Target channel (defaults to current)").addChannelTypes(ChannelType.GuildText).setRequired(false)
    )
    .addStringOption((o) => o.setName("reply_to").setDescription("Optional message ID to reply to").setRequired(false)),

  new SlashCommandBuilder()
    .setName("sticky")
    .setDescription("Manage normal-message sticky notes (NOT Components V2) (Staff)")
    .addSubcommand((s) =>
      s
        .setName("set")
        .setDescription("Set a sticky note in the current channel (normal message)")
        .addStringOption((o) => o.setName("message").setDescription("Sticky note text").setRequired(true))
    )
    .addSubcommand((s) => s.setName("remove").setDescription("Remove the sticky note from this channel"))
    .addSubcommand((s) => s.setName("list").setDescription("List all active sticky notes in this server")),

  new SlashCommandBuilder()
    .setName("announce")
    .setDescription("Send a clean announcement message (Staff)")
    .addStringOption((o) => o.setName("message").setDescription("Announcement text").setRequired(true))
    .addChannelOption((o) =>
      o.setName("channel").setDescription("Target channel").addChannelTypes(ChannelType.GuildText).setRequired(false)
    )
    .addRoleOption((o) => o.setName("ping_role").setDescription("Optional role to ping").setRequired(false))
    .addBooleanOption((o) => o.setName("ping_everyone").setDescription("Ping @everyone?").setRequired(false)),

  new SlashCommandBuilder()
    .setName("dm")
    .setDescription("DM a customer as Ormo Shop Manager (Staff)")
    .addUserOption((o) => o.setName("user").setDescription("User to DM").setRequired(true))
    .addStringOption((o) => o.setName("message").setDescription("Message to send").setRequired(true)),

  new SlashCommandBuilder()
    .setName("role")
    .setDescription("Add or remove a role from a member (Staff)")
    .addSubcommand((s) =>
      s
        .setName("add")
        .setDescription("Add a role to a user")
        .addUserOption((o) => o.setName("user").setDescription("Target user").setRequired(true))
        .addRoleOption((o) => o.setName("role").setDescription("Role to add").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("remove")
        .setDescription("Remove a role from a user")
        .addUserOption((o) => o.setName("user").setDescription("Target user").setRequired(true))
        .addRoleOption((o) => o.setName("role").setDescription("Role to remove").setRequired(true))
    ),

  new SlashCommandBuilder()
    .setName("bot")
    .setDescription("Bot utility commands")
    .addSubcommand((s) => s.setName("ping").setDescription("Check bot latency"))
    .addSubcommand((s) => s.setName("info").setDescription("Show bot uptime, guilds, and memory info")),

  new SlashCommandBuilder()
    .setName("mod")
    .setDescription("Full moderation suite for Ormo Shop (Staff)")
    .addSubcommand((s) =>
      s
        .setName("ban")
        .setDescription("Ban a user from the server")
        .addUserOption((o) => o.setName("user").setDescription("User to ban").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
        .addIntegerOption((o) =>
          o.setName("delete_days").setDescription("Delete message days (0–7)").setMinValue(0).setMaxValue(7).setRequired(false)
        )
    )
    .addSubcommand((s) =>
      s
        .setName("unban")
        .setDescription("Unban a user by ID")
        .addStringOption((o) => o.setName("user_id").setDescription("User ID to unban").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    )
    .addSubcommand((s) =>
      s
        .setName("kick")
        .setDescription("Kick a member from the server")
        .addUserOption((o) => o.setName("user").setDescription("User to kick").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    )
    .addSubcommand((s) =>
      s
        .setName("timeout")
        .setDescription("Timeout (mute) a member")
        .addUserOption((o) => o.setName("user").setDescription("User to timeout").setRequired(true))
        .addIntegerOption((o) =>
          o.setName("minutes").setDescription("Duration in minutes (1–40320)").setMinValue(1).setMaxValue(40320).setRequired(true)
        )
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    )
    .addSubcommand((s) =>
      s
        .setName("untimeout")
        .setDescription("Remove timeout from a member")
        .addUserOption((o) => o.setName("user").setDescription("User to untimeout").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(false))
    )
    .addSubcommand((s) =>
      s
        .setName("purge")
        .setDescription("Bulk delete messages in this channel")
        .addIntegerOption((o) =>
          o.setName("amount").setDescription("Number of messages (1–100)").setMinValue(1).setMaxValue(100).setRequired(true)
        )
        .addUserOption((o) => o.setName("user").setDescription("Only delete messages from this user").setRequired(false))
    )
    .addSubcommand((s) => s.setName("lock").setDescription("Lock the current channel for @everyone"))
    .addSubcommand((s) => s.setName("unlock").setDescription("Unlock the current channel for @everyone"))
    .addSubcommand((s) =>
      s
        .setName("slowmode")
        .setDescription("Set slowmode in the current channel")
        .addIntegerOption((o) =>
          o.setName("seconds").setDescription("Seconds (0 to disable, max 21600)").setMinValue(0).setMaxValue(21600).setRequired(true)
        )
    )
    .addSubcommand((s) =>
      s
        .setName("warn")
        .setDescription("Warn a member (saved in Supabase)")
        .addUserOption((o) => o.setName("user").setDescription("User to warn").setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("warnings")
        .setDescription("View a member's warnings")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    )
    .addSubcommand((s) =>
      s
        .setName("clearwarns")
        .setDescription("Clear all warnings for a member")
        .addUserOption((o) => o.setName("user").setDescription("User").setRequired(true))
    ),
];

async function executeCommand(interaction, ctx = {}) {
  const { commandName, options, guild, member, user, channel } = interaction;
  const config = await db.getConfig(guild.id);

  if (commandName === "help") {
    return interaction.reply(v2Ephemeral(buildHelpPanel(config)));
  }

  if (commandName === "bot") {
    const sub = options.getSubcommand();
    if (sub === "ping") {
      return interaction.reply(
        v2Ephemeral(
          buildNotice("Pong! 🏓", `WebSocket Ping: \`${interaction.client.ws.ping}ms\``, COLORS.SUCCESS)
        )
      );
    }
    if (sub === "info") {
      const mem = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      const up = Math.floor(process.uptime());
      const h = Math.floor(up / 3600);
      const m = Math.floor((up % 3600) / 60);
      return interaction.reply(
        v2Ephemeral(
          buildNotice(
            "Ormo Shop Manager — Info",
            `> **Uptime:** \`${h}h ${m}m\`\n> **Guilds:** \`${interaction.client.guilds.cache.size}\`\n> **Memory:** \`${mem} MB\`\n> **Node:** \`${process.version}\``,
            COLORS.INFO
          )
        )
      );
    }
  }

  if (commandName === "buy") {
    await db.ensureSeededCatalog(guild.id);
    const [categories, services] = await Promise.all([
      db.getCategories(guild.id),
      db.getServices(guild.id),
    ]);
    return interaction.reply(v2Ephemeral(buildCatalogPanel(config, categories, services, "all")));
  }

  if (commandName === "legit") {
    const stats = await db.getLegitStats(guild.id);
    return interaction.reply(v2Payload(buildLegitPanel(config, stats)));
  }

  if (commandName === "vouch") {
    const rating = options.getInteger("rating");
    const item = options.getString("item");
    const comment = options.getString("comment");
    const vouch = await db.addVouch({
      guild_id: guild.id,
      user_id: user.id,
      rating,
      item,
      comment,
    });
    const card = buildVouchCard(config, vouch, user);
    if (config.vouch_channel_id && config.vouch_channel_id !== channel.id) {
      const target = await guild.channels.fetch(config.vouch_channel_id).catch(() => null);
      if (target) {
        await target.send(v2Payload(card));
        return interaction.reply(
          v2Ephemeral(buildNotice("Vouch Posted", `Thanks for vouching! Posted in <#${target.id}>.`, COLORS.SUCCESS))
        );
      }
    }
    return interaction.reply(v2Payload(card));
  }

  if (commandName === "order") {
    const sub = options.getSubcommand();
    if (sub === "list") {
      const [tickets, orders] = await Promise.all([
        db.getUserTickets(guild.id, user.id),
        db.getUserOrders(guild.id, user.id),
      ]);
      return interaction.reply(v2Ephemeral(buildMyOrdersPanel(config, tickets, orders)));
    }
    if (sub === "stats") {
      if (!isStaff(member, config)) {
        return interaction.reply(v2Ephemeral(buildNotice("Staff Only", "Only staff can view shop stats.", COLORS.DANGER)));
      }
      const stats = await db.getShopStats(guild.id);
      return interaction.reply(v2Ephemeral(buildStatsPanel(config, stats)));
    }
  }

  // Staff/Admin commands below
  if (!isStaff(member, config)) {
    return interaction.reply(
      v2Ephemeral(buildNotice("Permission Denied", "This command is for Ormo Shop staff/admins only.", COLORS.DANGER))
    );
  }

  if (commandName === "setup") {
    const sub = options.getSubcommand();
    if (sub === "ticket-panel") {
      await channel.send(v2Payload(buildTicketPanel(config)));
      return interaction.reply(v2Ephemeral(buildNotice("Posted", "Ticket panel sent!", COLORS.SUCCESS)));
    }
    if (sub === "catalog-panel") {
      await db.ensureSeededCatalog(guild.id);
      const [categories, services] = await Promise.all([
        db.getCategories(guild.id),
        db.getServices(guild.id),
      ]);
      await channel.send(v2Payload(buildCatalogPanel(config, categories, services, "all")));
      return interaction.reply(v2Ephemeral(buildNotice("Posted", "Auto-Buy Catalog panel sent!", COLORS.SUCCESS)));
    }
    if (sub === "aged-accs-panel") {
      await channel.send(v2Payload(buildAgedAccsPanel(config)));
      return interaction.reply(v2Ephemeral(buildNotice("Posted", "Aged Accounts panel sent!", COLORS.SUCCESS)));
    }
    if (sub === "restock-role-panel") {
      await channel.send(v2Payload(buildAutoRolePanel(config)));
      return interaction.reply(v2Ephemeral(buildNotice("Posted", "Restock Ping autorole panel sent!", COLORS.SUCCESS)));
    }
    if (sub === "refund-policy-panel") {
      await channel.send(v2Payload(buildRefundPolicyPanel(config)));
      return interaction.reply(v2Ephemeral(buildNotice("Posted", "Refund & Replacement Policy panel sent!", COLORS.SUCCESS)));
    }
    if (sub === "legit-panel") {
      const stats = await db.getLegitStats(guild.id);
      const msg = await channel.send(v2Payload(buildLegitPanel(config, stats)));
      await db.updateConfig(guild.id, { legit_message_id: msg.id, legit_channel_id: channel.id });
      return interaction.reply(v2Ephemeral(buildNotice("Posted", "Are We Legit? live panel sent!", COLORS.SUCCESS)));
    }
    if (sub === "set-category") {
      const ch = options.getChannel("category");
      await db.updateConfig(guild.id, { ticket_category_id: ch.id });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", `Ticket category set to **${ch.name}**.`, COLORS.SUCCESS)));
    }
    if (sub === "set-staff-role") {
      const role = options.getRole("role");
      await db.updateConfig(guild.id, { staff_role_id: role.id });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", `Staff role set to <@&${role.id}>.`, COLORS.SUCCESS)));
    }
    if (sub === "set-restock-role") {
      const role = options.getRole("role");
      await db.updateConfig(guild.id, { restock_role_id: role.id });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", `Restock role set to <@&${role.id}>.`, COLORS.SUCCESS)));
    }
    if (sub === "set-log-channel") {
      const ch = options.getChannel("channel");
      await db.updateConfig(guild.id, { log_channel_id: ch.id });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", `Log channel set to <#${ch.id}>.`, COLORS.SUCCESS)));
    }
    if (sub === "set-vouch-channel") {
      const ch = options.getChannel("channel");
      await db.updateConfig(guild.id, { vouch_channel_id: ch.id });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", `Vouch channel set to <#${ch.id}>.`, COLORS.SUCCESS)));
    }
    if (sub === "set-restock-channel") {
      const ch = options.getChannel("channel");
      await db.updateConfig(guild.id, { restock_channel_id: ch.id });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", `Restock channel set to <#${ch.id}>.`, COLORS.SUCCESS)));
    }
    if (sub === "set-payments") {
      const text = options.getString("text");
      await db.updateConfig(guild.id, { payments_text: text });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", `Payments updated to:\n${text}`, COLORS.SUCCESS)));
    }
    if (sub === "set-banner") {
      const url = options.getString("url");
      await db.updateConfig(guild.id, { banner_url: url });
      return interaction.reply(v2Ephemeral(buildNotice("Updated", "Banner URL saved!", COLORS.SUCCESS)));
    }
  }

  if (commandName === "service") {
    const sub = options.getSubcommand();
    if (sub === "add") {
      const svc = await db.addService(guild.id, {
        category_slug: options.getString("category"),
        name: options.getString("name"),
        price_label: options.getString("price"),
        description: options.getString("description") || "",
        emoji: options.getString("emoji") || "🛒",
        in_stock: true,
      });
      return interaction.reply(
        v2Ephemeral(buildNotice("Service Added", `Added **${svc.name}** (\`#${svc.id}\`) — ${svc.price_label}`, COLORS.SUCCESS))
      );
    }
    if (sub === "stock") {
      const id = options.getInteger("id");
      const inStock = options.getBoolean("in_stock");
      const svc = await db.updateService(guild.id, id, { in_stock: inStock });
      return interaction.reply(
        v2Ephemeral(
          buildNotice(
            "Stock Updated",
            `**${svc.name}** is now ${inStock ? "🟢 **In Stock**" : "🔴 **Out of Stock**"}.`,
            COLORS.SUCCESS
          )
        )
      );
    }
    if (sub === "remove") {
      const id = options.getInteger("id");
      await db.removeService(guild.id, id);
      return interaction.reply(v2Ephemeral(buildNotice("Removed", `Deleted service \`#${id}\`.`, COLORS.SUCCESS)));
    }
    if (sub === "list") {
      await db.ensureSeededCatalog(guild.id);
      const services = await db.getServices(guild.id);
      const lines = services
        .slice(0, 30)
        .map((s) => `> \`#${s.id}\` [${s.category_slug}] **${s.name}** — ${s.price_label} ${s.in_stock ? "🟢" : "🔴"}`)
        .join("\n");
      return interaction.reply(
        v2Ephemeral(buildNotice("Catalog Services", lines || "_No services yet._", COLORS.INFO))
      );
    }
  }

  if (commandName === "category") {
    const sub = options.getSubcommand();
    if (sub === "add") {
      const cat = await db.addCategory(guild.id, {
        slug: options.getString("slug"),
        name: options.getString("name"),
        emoji: options.getString("emoji") || "💙",
      });
      return interaction.reply(v2Ephemeral(buildNotice("Category Saved", `${cat.emoji} **${cat.name}** (\`${cat.slug}\`)`, COLORS.SUCCESS)));
    }
    if (sub === "remove") {
      const slug = options.getString("slug");
      await db.removeCategory(guild.id, slug);
      return interaction.reply(v2Ephemeral(buildNotice("Category Removed", `Removed \`${slug}\`.`, COLORS.SUCCESS)));
    }
    if (sub === "list") {
      const cats = await db.getCategories(guild.id);
      const lines = cats.map((c) => `> ${c.emoji} **${c.name}** (\`${c.slug}\`)`).join("\n");
      return interaction.reply(v2Ephemeral(buildNotice("Catalog Categories", lines || "_No categories yet._", COLORS.INFO)));
    }
  }

  if (commandName === "restock") {
    const payload = {
      item: options.getString("item"),
      amount: options.getString("amount"),
      price: options.getString("price"),
      note: options.getString("note") || "",
    };
    const target = config.restock_channel_id
      ? await guild.channels.fetch(config.restock_channel_id).catch(() => channel)
      : channel;

    if (config.restock_role_id) {
      await target.send({ content: `<@&${config.restock_role_id}>`, allowedMentions: { parse: ["roles"] } });
    }
    await target.send(v2Payload(buildRestockAlert(config, payload)));
    return interaction.reply(v2Ephemeral(buildNotice("Restock Announced", `Posted in <#${target.id}>!`, COLORS.SUCCESS)));
  }

  if (commandName === "ticket") {
    const sub = options.getSubcommand();
    const ticket = await db.getTicketByChannel(channel.id);
    if (!ticket) {
      return interaction.reply(v2Ephemeral(buildNotice("Not a Ticket", "Run this inside a ticket channel.", COLORS.WARNING)));
    }
    if (sub === "claim") {
      await db.updateTicket(channel.id, { status: "claimed", claimed_by: user.id });
      return interaction.reply(v2Payload(buildNotice("Ticket Claimed", `<@${user.id}> claimed this ticket.`, COLORS.INFO)));
    }
    if (sub === "rename") {
      const name = options.getString("name").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 90);
      await channel.setName(name);
      return interaction.reply(v2Ephemeral(buildNotice("Renamed", `Channel renamed to \`${name}\`.`, COLORS.SUCCESS)));
    }
    if (sub === "add") {
      const target = options.getUser("user");
      await channel.permissionOverwrites.edit(target.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });
      return interaction.reply(v2Payload(buildNotice("User Added", `Added <@${target.id}> to this ticket.`, COLORS.SUCCESS)));
    }
    if (sub === "remove") {
      const target = options.getUser("user");
      await channel.permissionOverwrites.delete(target.id);
      return interaction.reply(v2Payload(buildNotice("User Removed", `Removed <@${target.id}> from this ticket.`, COLORS.WARNING)));
    }
    if (sub === "transcript") {
      await interaction.deferReply({ flags: 64 });
      const buf = await generateTranscript(channel);
      const file = new AttachmentBuilder(buf, { name: `${channel.name}-transcript.txt` });
      return interaction.editReply({
        ...v2Payload(buildNotice("Transcript Ready", `Saved transcript for <#${channel.id}>.`, COLORS.INFO)),
        files: [file],
      });
    }
    if (sub === "close") {
      await interaction.deferReply();
      const buf = await generateTranscript(channel);
      const file = new AttachmentBuilder(buf, { name: `${channel.name}-transcript.txt` });
      await db.updateTicket(channel.id, { status: "closed", closed_at: new Date().toISOString() });
      await logToChannel(
        guild,
        config,
        `Ticket #${String(ticket.ticket_number).padStart(3, "0")} Closed`,
        `**Closed by:** <@${user.id}>\n**Customer:** <@${ticket.user_id}>`,
        COLORS.DANGER,
        [file]
      );
      await interaction.editReply(
        v2Payload(buildNotice("Closing Ticket", "Transcript saved. Deleting channel in **5 seconds**.", COLORS.DANGER))
      );
      setTimeout(() => channel.delete("Ormo Shop ticket closed").catch(() => {}), 5000);
    }
  }

  if (commandName === "emojis") {
    const sub = options.getSubcommand();
    if (sub === "list") {
      const merged = { ...DEFAULT_EMOJIS, ...(config.custom_emojis || {}) };
      const lines = Object.entries(merged)
        .map(([k, v]) => `\`${k}\`: ${v}`)
        .join("  •  ");
      return interaction.reply(
        v2Ephemeral(
          buildNotice(
            "Emoji Registry",
            `Override any key with an animated emoji using \`/emojis set key:<key> emoji:<a:name:id>\`\n\n${lines}`,
            COLORS.ACCENT
          )
        )
      );
    }
    if (sub === "set") {
      const key = options.getString("key").trim();
      const emoji = options.getString("emoji").trim();
      const updated = { ...(config.custom_emojis || {}), [key]: emoji };
      await db.updateConfig(guild.id, { custom_emojis: updated });
      return interaction.reply(
        v2Ephemeral(buildNotice("Emoji Updated", `Set \`${key}\` → ${emoji}`, COLORS.SUCCESS))
      );
    }
  }

  // Normal message type (NOT Components V2)
  if (commandName === "say") {
    const text = options.getString("message");
    const target = options.getChannel("channel") || channel;
    const replyTo = options.getString("reply_to");
    const payload = { content: text };
    if (replyTo) {
      payload.reply = { messageReference: replyTo, failIfNotExists: false };
    }
    await target.send(payload);
    return interaction.reply(
      v2Ephemeral(buildNotice("Message Sent", `Sent normal message in <#${target.id}>.`, COLORS.SUCCESS))
    );
  }

  // Sticky notes — normal message type (NOT Components V2)
  if (commandName === "sticky") {
    const sub = options.getSubcommand();
    const cache = ctx.stickyCache;
    if (sub === "set") {
      const text = options.getString("message");
      const existing = await db.getSticky(channel.id);
      if (existing?.last_message_id) {
        await channel.messages.delete(existing.last_message_id).catch(() => {});
      }
      const sent = await channel.send({ content: text });
      const saved = await db.setSticky(guild.id, channel.id, text, user.id, sent.id);
      if (cache) cache.set(channel.id, saved);
      return interaction.reply(
        v2Ephemeral(
          buildNotice("Sticky Note Set", `Sticky normal message is now active in <#${channel.id}>.`, COLORS.SUCCESS)
        )
      );
    }
    if (sub === "remove") {
      const existing = await db.getSticky(channel.id);
      if (existing?.last_message_id) {
        await channel.messages.delete(existing.last_message_id).catch(() => {});
      }
      await db.removeSticky(channel.id);
      if (cache) cache.set(channel.id, null);
      return interaction.reply(
        v2Ephemeral(buildNotice("Sticky Removed", `Removed sticky note from <#${channel.id}>.`, COLORS.SUCCESS))
      );
    }
    if (sub === "list") {
      const list = await db.getAllStickies(guild.id);
      const lines = list.map((s) => `> <#${s.channel_id}> — ${s.content.slice(0, 60)}`).join("\n");
      return interaction.reply(
        v2Ephemeral(buildNotice("Active Sticky Notes", lines || "_No sticky notes set._", COLORS.INFO))
      );
    }
  }

  if (commandName === "announce") {
    const text = options.getString("message");
    const target = options.getChannel("channel") || channel;
    const pingRole = options.getRole("ping_role");
    const pingEveryone = options.getBoolean("ping_everyone");
    const prefix = pingEveryone ? "@everyone\n" : pingRole ? `<@&${pingRole.id}>\n` : "";
    await target.send({
      content: `${prefix}${text}`,
      allowedMentions: { parse: pingEveryone ? ["everyone"] : ["roles"] },
    });
    return interaction.reply(
      v2Ephemeral(buildNotice("Announcement Sent", `Posted in <#${target.id}>.`, COLORS.SUCCESS))
    );
  }

  if (commandName === "dm") {
    const target = options.getUser("user");
    const text = options.getString("message");
    try {
      await target.send({ content: `**${config.shop_name || "ORMO SHOP"}:**\n${text}` });
      return interaction.reply(
        v2Ephemeral(buildNotice("DM Sent", `Successfully sent DM to <@${target.id}>.`, COLORS.SUCCESS))
      );
    } catch {
      return interaction.reply(
        v2Ephemeral(buildNotice("DM Failed", `Could not DM <@${target.id}> (DMs may be closed).`, COLORS.DANGER))
      );
    }
  }

  if (commandName === "role") {
    const sub = options.getSubcommand();
    const targetUser = options.getUser("user");
    const role = options.getRole("role");
    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
    if (!targetMember) {
      return interaction.reply(v2Ephemeral(buildNotice("Not Found", "Member not found in this server.", COLORS.WARNING)));
    }
    if (sub === "add") {
      await targetMember.roles.add(role);
      return interaction.reply(
        v2Ephemeral(buildNotice("Role Added", `Added <@&${role.id}> to <@${targetUser.id}>.`, COLORS.SUCCESS))
      );
    }
    if (sub === "remove") {
      await targetMember.roles.remove(role);
      return interaction.reply(
        v2Ephemeral(buildNotice("Role Removed", `Removed <@&${role.id}> from <@${targetUser.id}>.`, COLORS.SUCCESS))
      );
    }
  }

  if (commandName === "mod") {
    const sub = options.getSubcommand();
    if (sub === "ban") {
      const target = options.getUser("user");
      const reason = options.getString("reason") || "No reason provided";
      const days = options.getInteger("delete_days") || 0;
      await guild.members.ban(target.id, { reason, deleteMessageSeconds: days * 86400 });
      await logToChannel(guild, config, "Member Banned", `**User:** <@${target.id}>\n**By:** <@${user.id}>\n**Reason:** ${reason}`, COLORS.DANGER);
      return interaction.reply(v2Payload(buildNotice("Member Banned", `Banned <@${target.id}> — ${reason}`, COLORS.DANGER)));
    }
    if (sub === "unban") {
      const userId = options.getString("user_id").trim();
      const reason = options.getString("reason") || "No reason provided";
      await guild.members.unban(userId, reason);
      await logToChannel(guild, config, "Member Unbanned", `**User ID:** \`${userId}\`\n**By:** <@${user.id}>\n**Reason:** ${reason}`, COLORS.SUCCESS);
      return interaction.reply(v2Payload(buildNotice("Member Unbanned", `Unbanned \`${userId}\` — ${reason}`, COLORS.SUCCESS)));
    }
    if (sub === "kick") {
      const target = options.getUser("user");
      const reason = options.getString("reason") || "No reason provided";
      const m = await guild.members.fetch(target.id);
      await m.kick(reason);
      await logToChannel(guild, config, "Member Kicked", `**User:** <@${target.id}>\n**By:** <@${user.id}>\n**Reason:** ${reason}`, COLORS.WARNING);
      return interaction.reply(v2Payload(buildNotice("Member Kicked", `Kicked <@${target.id}> — ${reason}`, COLORS.WARNING)));
    }
    if (sub === "timeout") {
      const target = options.getUser("user");
      const minutes = options.getInteger("minutes");
      const reason = options.getString("reason") || "No reason provided";
      const m = await guild.members.fetch(target.id);
      await m.timeout(minutes * 60 * 1000, reason);
      await logToChannel(guild, config, "Member Timed Out", `**User:** <@${target.id}>\n**Duration:** ${minutes}m\n**By:** <@${user.id}>\n**Reason:** ${reason}`, COLORS.WARNING);
      return interaction.reply(v2Payload(buildNotice("Timed Out", `Timed out <@${target.id}> for **${minutes}m** — ${reason}`, COLORS.WARNING)));
    }
    if (sub === "untimeout") {
      const target = options.getUser("user");
      const reason = options.getString("reason") || "No reason provided";
      const m = await guild.members.fetch(target.id);
      await m.timeout(null, reason);
      return interaction.reply(v2Payload(buildNotice("Timeout Removed", `Removed timeout from <@${target.id}>.`, COLORS.SUCCESS)));
    }
    if (sub === "purge") {
      const amount = options.getInteger("amount");
      const filterUser = options.getUser("user");
      await interaction.deferReply({ flags: 64 });
      const fetched = await channel.messages.fetch({ limit: amount });
      const toDelete = filterUser ? fetched.filter((msg) => msg.author.id === filterUser.id) : fetched;
      const deleted = await channel.bulkDelete(toDelete, true);
      return interaction.editReply(
        v2Payload(buildNotice("Purge Complete", `Deleted **${deleted.size}** messages.`, COLORS.SUCCESS))
      );
    }
    if (sub === "lock") {
      await channel.permissionOverwrites.edit(guild.roles.everyone.id, { SendMessages: false });
      return interaction.reply(v2Payload(buildNotice("Channel Locked", `Locked <#${channel.id}> for @everyone.`, COLORS.DANGER)));
    }
    if (sub === "unlock") {
      await channel.permissionOverwrites.edit(guild.roles.everyone.id, { SendMessages: null });
      return interaction.reply(v2Payload(buildNotice("Channel Unlocked", `Unlocked <#${channel.id}> for @everyone.`, COLORS.SUCCESS)));
    }
    if (sub === "slowmode") {
      const seconds = options.getInteger("seconds");
      await channel.setRateLimitPerUser(seconds);
      return interaction.reply(
        v2Payload(buildNotice("Slowmode Updated", seconds === 0 ? "Disabled slowmode." : `Set slowmode to **${seconds}s**.`, COLORS.INFO))
      );
    }
    if (sub === "warn") {
      const target = options.getUser("user");
      const reason = options.getString("reason");
      const warn = await db.addWarning(guild.id, target.id, user.id, reason);
      await logToChannel(guild, config, `Warning #${warn.id}`, `**User:** <@${target.id}>\n**By:** <@${user.id}>\n**Reason:** ${reason}`, COLORS.WARNING);
      return interaction.reply(v2Payload(buildNotice("Member Warned", `Warned <@${target.id}> (\`#${warn.id}\`) — ${reason}`, COLORS.WARNING)));
    }
    if (sub === "warnings") {
      const target = options.getUser("user");
      const list = await db.getWarnings(guild.id, target.id);
      const lines = list.map((w) => `> \`#${w.id}\` ${w.reason} — by <@${w.moderator_id}>`).join("\n");
      return interaction.reply(
        v2Ephemeral(buildNotice(`Warnings for ${target.username}`, lines || "_Clean record — no warnings!_", COLORS.INFO))
      );
    }
    if (sub === "clearwarns") {
      const target = options.getUser("user");
      await db.clearWarnings(guild.id, target.id);
      return interaction.reply(v2Ephemeral(buildNotice("Warnings Cleared", `Cleared all warnings for <@${target.id}>.`, COLORS.SUCCESS)));
    }
  }
}

module.exports = { commands, executeCommand };
