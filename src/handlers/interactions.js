const {
  ActionRowBuilder,
  AttachmentBuilder,
  ChannelType,
  ModalBuilder,
  PermissionsBitField,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");
const { COLORS, isStaff } = require("../config");
const db = require("../db");
const music = require("../music");
const {
  v2Payload,
  v2Ephemeral,
  buildNotice,
  buildCatalogPanel,
  buildLegitPanel,
  buildLegitAdminPanel,
  buildTicketWelcome,
  buildMyOrdersPanel,
} = require("../ui");

function sanitizeName(str) {
  return String(str || "user")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "user";
}

async function generateTranscript(channel) {
  const messages = [];
  let lastId;
  for (let i = 0; i < 5; i++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(lastId ? { before: lastId } : {}) });
    if (batch.size === 0) break;
    messages.push(...batch.values());
    lastId = batch.last().id;
    if (batch.size < 100) break;
  }
  messages.reverse();
  const lines = messages.map((m) => {
    const ts = new Date(m.createdTimestamp).toISOString();
    const content = m.content || "[Components V2 / Attachment]";
    return `[${ts}] ${m.author?.tag || "Unknown"}: ${content}`;
  });
  return Buffer.from(
    `=== Ormo Shop Ticket Transcript: #${channel.name} ===\n\n` + lines.join("\n"),
    "utf8"
  );
}

async function logToChannel(guild, config, title, body, color = COLORS.PRIMARY, files = []) {
  if (!config?.log_channel_id) return;
  try {
    const ch = await guild.channels.fetch(config.log_channel_id).catch(() => null);
    if (!ch) return;
    await ch.send({ ...v2Payload(buildNotice(title, body, color)), files });
  } catch (err) {
    console.error("[ormo-log] Failed to log:", err.message);
  }
}

async function openTicket(interaction, { type, serviceName, details, serviceId = null, priceLabel = null }) {
  const { guild, user } = interaction;
  const config = await db.getConfig(guild.id);
  const ticketNum = await db.nextTicketNumber(guild.id);
  const numStr = String(ticketNum).padStart(3, "0");
  const channelName = `${sanitizeName(type)}-${numStr}-${sanitizeName(user.username)}`;

  const overwrites = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionsBitField.Flags.ViewChannel],
    },
    {
      id: user.id,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
      ],
    },
    {
      id: guild.members.me.id,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ManageChannels,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
      ],
    },
  ];

  if (config.staff_role_id) {
    overwrites.push({
      id: config.staff_role_id,
      allow: [
        PermissionsBitField.Flags.ViewChannel,
        PermissionsBitField.Flags.SendMessages,
        PermissionsBitField.Flags.ReadMessageHistory,
        PermissionsBitField.Flags.AttachFiles,
      ],
    });
  }

  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: config.ticket_category_id || undefined,
    topic: `Ormo Shop Ticket #${numStr} | ${user.tag} (${user.id}) | ${serviceName || type}`,
    permissionOverwrites: overwrites,
  });

  const ticket = await db.createTicketRecord({
    ticket_number: ticketNum,
    guild_id: guild.id,
    channel_id: channel.id,
    user_id: user.id,
    ticket_type: type,
    service_name: serviceName || null,
    details: details || null,
    status: "open",
  });

  if (type === "order" || type === "aged") {
    await db.createOrder({
      guild_id: guild.id,
      ticket_id: ticket.id,
      user_id: user.id,
      service_id: serviceId,
      service_name: serviceName || "Aged Account",
      quantity: 1,
      price_label: priceLabel || "TBD",
      status: "pending",
      notes: details || null,
    });
  }

  await channel.send(v2Payload(buildTicketWelcome(config, ticket, user)));
  if (config.staff_role_id) {
    await channel.send({ content: `<@&${config.staff_role_id}> <@${user.id}>`, allowedMentions: { parse: ["roles", "users"] } });
  }

  await logToChannel(
    guild,
    config,
    `Ticket #${numStr} Opened`,
    `**Customer:** <@${user.id}>\n**Channel:** <#${channel.id}>\n**Service:** ${serviceName || type}`,
    COLORS.SUCCESS
  );

  return channel;
}

async function handleButton(interaction) {
  const { customId, guild, member, user, channel } = interaction;
  const config = await db.getConfig(guild.id);

  if (customId === "ormo:browse") {
    await db.ensureSeededCatalog(guild.id);
    const [categories, services] = await Promise.all([
      db.getCategories(guild.id),
      db.getServices(guild.id),
    ]);
    return interaction.reply(v2Ephemeral(buildCatalogPanel(config, categories, services, "all")));
  }

  if (customId === "ormo:custom_order") {
    const modal = new ModalBuilder()
      .setCustomId("ormo:modal_custom_order")
      .setTitle("Request a Custom Order");
    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("item")
          .setLabel("What do you need?")
          .setPlaceholder("e.g. Custom Discord bot, bulk Nitro, server setup...")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("budget")
          .setLabel("Budget & Payment Method")
          .setPlaceholder("e.g. $25 via LTC / PayPal F&F / UPI")
          .setStyle(TextInputStyle.Short)
          .setRequired(false)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("details")
          .setLabel("Extra Details")
          .setPlaceholder("Share requirements, deadline, or quantity...")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(false)
      )
    );
    return interaction.showModal(modal);
  }

  if (customId === "ormo:order_aged") {
    const modal = new ModalBuilder()
      .setCustomId("ormo:modal_aged_order")
      .setTitle("Order FA Aged Account");
    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("year")
          .setLabel("Account Year (2015–2025)")
          .setPlaceholder("e.g. 2019")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("qty")
          .setLabel("Quantity & Payment Method")
          .setPlaceholder("e.g. 2x via Crypto LTC / PayPal F&F")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );
    return interaction.showModal(modal);
  }

  if (customId === "ormo:my_orders") {
    const [tickets, orders] = await Promise.all([
      db.getUserTickets(guild.id, user.id),
      db.getUserOrders(guild.id, user.id),
    ]);
    return interaction.reply(v2Ephemeral(buildMyOrdersPanel(config, tickets, orders)));
  }

  if (customId === "ormo:toggle_restock_role") {
    if (!config.restock_role_id) {
      return interaction.reply(
        v2Ephemeral(
          buildNotice(
            "Role Not Configured",
            "An admin needs to run `/setup set-restock-role` first.",
            COLORS.WARNING
          )
        )
      );
    }
    const has = member.roles.cache.has(config.restock_role_id);
    if (has) {
      await member.roles.remove(config.restock_role_id);
      return interaction.reply(
        v2Ephemeral(
          buildNotice("Role Removed", `Removed <@&${config.restock_role_id}> from you.`, COLORS.INFO)
        )
      );
    } else {
      await member.roles.add(config.restock_role_id);
      return interaction.reply(
        v2Ephemeral(
          buildNotice(
            "Role Added",
            `You now have <@&${config.restock_role_id}> and will be pinged on fresh restocks!`,
            COLORS.SUCCESS
          )
        )
      );
    }
  }

  if (customId === "ormo:legit_yes" || customId === "ormo:legit_no") {
    const vote = customId === "ormo:legit_yes" ? "yes" : "no";
    const stats = await db.castLegitVote(guild.id, user.id, vote);
    await interaction.update(v2Payload(buildLegitPanel(config, stats)));
    return;
  }

  // Music player controls
  if (customId.startsWith("ormo:m_")) {
    const q = music.getQueue(guild.id);
    if (!q) {
      return interaction.reply(
        v2Ephemeral(buildNotice("Not Playing", "No active music session.", COLORS.WARNING))
      );
    }
    if (customId === "ormo:m_pause") {
      await q.player.setPaused(!q.player.paused);
      return interaction.update(v2Payload(music.buildNowPlaying(q)));
    }
    if (customId === "ormo:m_skip") {
      await q.player.stopTrack();
      return interaction.reply(v2Ephemeral(buildNotice("Skipped ⏭️", "Skipped to next track.", COLORS.INFO)));
    }
    if (customId === "ormo:m_loop") {
      const order = ["off", "track", "queue"];
      q.loop = order[(order.indexOf(q.loop) + 1) % order.length];
      return interaction.update(v2Payload(music.buildNowPlaying(q)));
    }
    if (customId === "ormo:m_shuffle") {
      music.shuffleQueue(q);
      return interaction.reply(v2Ephemeral(buildNotice("Shuffled 🔀", `Shuffled **${q.queue.length}** tracks.`, COLORS.SUCCESS)));
    }
    if (customId === "ormo:m_stop") {
      await music.stopMusic(guild.id);
      return interaction.reply(v2Payload(buildNotice("Stopped ⏹️", "Cleared queue and disconnected.", COLORS.DANGER)));
    }
  }

  // Ticket action buttons
  if (customId.startsWith("ormo:t_")) {
    const ticket = await db.getTicketByChannel(channel.id);
    if (!ticket) {
      return interaction.reply(
        v2Ephemeral(buildNotice("Not a Ticket", "This channel is not tracked as a shop ticket.", COLORS.WARNING))
      );
    }

    if (customId === "ormo:t_claim") {
      if (!isStaff(member, config)) {
        return interaction.reply(
          v2Ephemeral(buildNotice("Staff Only", "Only staff members can claim tickets.", COLORS.DANGER))
        );
      }
      await db.updateTicket(channel.id, { status: "claimed", claimed_by: user.id });
      return interaction.reply(
        v2Payload(buildNotice("Ticket Claimed", `<@${user.id}> is now handling this ticket.`, COLORS.INFO))
      );
    }

    if (customId === "ormo:t_paid") {
      if (!isStaff(member, config)) {
        return interaction.reply(
          v2Ephemeral(buildNotice("Staff Only", "Only staff members can mark orders paid.", COLORS.DANGER))
        );
      }
      await db.updateTicket(channel.id, { status: "paid" });
      return interaction.reply(
        v2Payload(buildNotice("Payment Confirmed", `Marked as **PAID** by <@${user.id}>. Preparing delivery!`, COLORS.SUCCESS))
      );
    }

    if (customId === "ormo:t_deliver") {
      if (!isStaff(member, config)) {
        return interaction.reply(
          v2Ephemeral(buildNotice("Staff Only", "Only staff members can mark orders delivered.", COLORS.DANGER))
        );
      }
      await db.updateTicket(channel.id, { status: "delivered" });
      return interaction.reply(
        v2Payload(
          buildNotice(
            "Order Delivered",
            `Marked as **DELIVERED** by <@${user.id}>.\n\nPlease leave a vouch using \`/vouch\`!`,
            COLORS.SUCCESS
          )
        )
      );
    }

    if (customId === "ormo:t_transcript") {
      await interaction.deferReply({ flags: 64 });
      const buf = await generateTranscript(channel);
      const file = new AttachmentBuilder(buf, { name: `${channel.name}-transcript.txt` });
      await interaction.editReply({
        ...v2Payload(buildNotice("Transcript Ready", `Generated transcript for <#${channel.id}>.`, COLORS.INFO)),
        files: [file],
      });
      return;
    }

    if (customId === "ormo:t_close") {
      await interaction.deferReply();
      const buf = await generateTranscript(channel);
      const file = new AttachmentBuilder(buf, { name: `${channel.name}-transcript.txt` });
      await db.updateTicket(channel.id, { status: "closed", closed_at: new Date().toISOString() });
      await logToChannel(
        guild,
        config,
        `Ticket #${String(ticket.ticket_number).padStart(3, "0")} Closed`,
        `**Closed by:** <@${user.id}>\n**Customer:** <@${ticket.user_id}>\n**Service:** ${ticket.service_name || ticket.ticket_type}`,
        COLORS.DANGER,
        [file]
      );
      await interaction.editReply(
        v2Payload(buildNotice("Closing Ticket", "Transcript saved. This channel will be deleted in **5 seconds**.", COLORS.DANGER))
      );
      setTimeout(() => channel.delete("Ormo Shop ticket closed").catch(() => {}), 5000);
      return;
    }
  }
}

async function handleSelectMenu(interaction) {
  const { customId, values, guild } = interaction;
  const config = await db.getConfig(guild.id);

  if (customId === "ormo:catalog_filter") {
    const selected = values[0] || "all";
    const [categories, services] = await Promise.all([
      db.getCategories(guild.id),
      db.getServices(guild.id),
    ]);
    return interaction.update(v2Payload(buildCatalogPanel(config, categories, services, selected)));
  }

  if (customId === "ormo:legit_admin_remove") {
    if (!isStaff(interaction.member, config)) {
      return interaction.reply(v2Ephemeral(buildNotice("Staff Only", "Only staff can manage legit votes.", COLORS.DANGER)));
    }
    const targetUserId = values[0];
    await db.removeLegitVote(guild.id, targetUserId);
    const votes = await db.getLegitVotes(guild.id);
    await interaction.update(v2Payload(buildLegitAdminPanel(config, votes)));
    return;
  }

  if (customId === "ormo:legit_admin_add_yes") {
    if (!isStaff(interaction.member, config)) {
      return interaction.reply(v2Ephemeral(buildNotice("Staff Only", "Only staff can manage legit votes.", COLORS.DANGER)));
    }
    const targetUserId = values[0];
    await db.castLegitVote(guild.id, targetUserId, "yes");
    const votes = await db.getLegitVotes(guild.id);
    await interaction.update(v2Payload(buildLegitAdminPanel(config, votes)));
    return;
  }

  if (customId === "ormo:catalog_buy") {
    const serviceId = values[0];
    const svc = await db.getServiceById(guild.id, serviceId);
    if (!svc) {
      return interaction.reply(
        v2Ephemeral(buildNotice("Service Not Found", "That service may have been removed.", COLORS.WARNING))
      );
    }
    if (!svc.in_stock) {
      return interaction.reply(
        v2Ephemeral(
          buildNotice(
            "Out of Stock",
            `**${svc.name}** is currently out of stock. Grab the **Restock Ping** role to be notified when it drops!`,
            COLORS.DANGER
          )
        )
      );
    }
    await interaction.deferReply({ flags: 64 });
    const ch = await openTicket(interaction, {
      type: "order",
      serviceId: svc.id,
      serviceName: `${svc.name} (${svc.price_label})`,
      priceLabel: svc.price_label,
      details: svc.description,
    });
    return interaction.editReply(
      v2Payload(
        buildNotice(
          "Order Ticket Created",
          `Your private ticket for **${svc.name}** (${svc.price_label}) is ready: <#${ch.id}>`,
          COLORS.SUCCESS
        )
      )
    );
  }
}

async function handleModal(interaction) {
  const { customId, fields } = interaction;

  if (customId === "ormo:modal_custom_order") {
    const item = fields.getTextInputValue("item");
    const budget = fields.getTextInputValue("budget") || "Not specified";
    const details = fields.getTextInputValue("details") || "";
    await interaction.deferReply({ flags: 64 });
    const ch = await openTicket(interaction, {
      type: "custom",
      serviceName: item,
      details: `**Budget/Payment:** ${budget}${details ? `\n${details}` : ""}`,
    });
    return interaction.editReply(
      v2Payload(
        buildNotice("Custom Order Opened", `Your custom order ticket is ready: <#${ch.id}>`, COLORS.SUCCESS)
      )
    );
  }

  if (customId === "ormo:modal_aged_order") {
    const year = fields.getTextInputValue("year");
    const qty = fields.getTextInputValue("qty");
    await interaction.deferReply({ flags: 64 });
    const ch = await openTicket(interaction, {
      type: "aged",
      serviceName: `FA Aged Account (${year})`,
      details: `**Quantity & Payment:** ${qty}`,
    });
    return interaction.editReply(
      v2Payload(
        buildNotice("Aged Account Order Opened", `Your ticket is ready: <#${ch.id}>`, COLORS.SUCCESS)
      )
    );
  }
}

module.exports = {
  handleButton,
  handleSelectMenu,
  handleModal,
  generateTranscript,
  openTicket,
  logToChannel,
};
