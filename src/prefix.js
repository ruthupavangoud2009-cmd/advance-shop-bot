const { PermissionsBitField } = require("discord.js");
const { COLORS, isStaff } = require("./config");
const db = require("./db");
const music = require("./music");
const {
  v2Payload,
  buildNotice,
  buildTicketPanel,
  buildCatalogPanel,
  buildAgedAccsPanel,
  buildAutoRolePanel,
  buildRefundPolicyPanel,
  buildLegitPanel,
  buildLegitAdminPanel,
  buildMyOrdersPanel,
  buildVouchCard,
  buildStatsPanel,
  buildHelpPanel,
} = require("./ui");

const DEFAULT_PREFIX = process.env.PREFIX || "!";

function parsePrefix(content) {
  if (!content.startsWith(DEFAULT_PREFIX)) return null;
  const raw = content.slice(DEFAULT_PREFIX.length).trim();
  if (!raw) return null;
  const parts = raw.split(/\s+/);
  const cmd = parts.shift().toLowerCase();
  return { cmd, args: parts, text: parts.join(" ") };
}

async function handlePrefixCommand(message, { stickyCache } = {}) {
  if (!message.guild || message.author.bot) return false;
  const parsed = parsePrefix(message.content);
  if (!parsed) return false;

  const { cmd, args, text } = parsed;
  const { guild, channel, member, author } = message;
  const replyV2 = (container) => message.reply(v2Payload(container));

  try {
    // --- HELP & BOT ---
    if (cmd === "help" || cmd === "h") {
      const cfg = await db.getConfig(guild.id);
      await replyV2(
        buildNotice(
          `Ormo Shop Manager • Prefix: \`${DEFAULT_PREFIX}\``,
          `**Shop:** \`${DEFAULT_PREFIX}buy\`, \`${DEFAULT_PREFIX}myorders\`, \`${DEFAULT_PREFIX}legit\`, \`${DEFAULT_PREFIX}vouch <1-5> <item> | <comment>\`, \`${DEFAULT_PREFIX}stats\`\n` +
            `**Panels (Staff):** \`${DEFAULT_PREFIX}ticketpanel\`, \`${DEFAULT_PREFIX}catalogpanel\`, \`${DEFAULT_PREFIX}agedpanel\`, \`${DEFAULT_PREFIX}rolespanel\`, \`${DEFAULT_PREFIX}refundpanel\`, \`${DEFAULT_PREFIX}legitpanel\`\n` +
            `**Bot/Sticky (Staff):** \`${DEFAULT_PREFIX}say <msg>\`, \`${DEFAULT_PREFIX}sticky <msg|off>\`, \`${DEFAULT_PREFIX}announce <msg>\`, \`${DEFAULT_PREFIX}ping\`, \`${DEFAULT_PREFIX}botinfo\`\n` +
            `**Moderation (Staff):** \`${DEFAULT_PREFIX}ban\`, \`${DEFAULT_PREFIX}unban\`, \`${DEFAULT_PREFIX}kick\`, \`${DEFAULT_PREFIX}timeout\`, \`${DEFAULT_PREFIX}untimeout\`, \`${DEFAULT_PREFIX}purge\`, \`${DEFAULT_PREFIX}lock\`, \`${DEFAULT_PREFIX}unlock\`, \`${DEFAULT_PREFIX}slowmode\`, \`${DEFAULT_PREFIX}warn\`, \`${DEFAULT_PREFIX}warnings\`, \`${DEFAULT_PREFIX}clearwarns\`\n` +
            `**Music (Lavalink):** \`${DEFAULT_PREFIX}play\`, \`${DEFAULT_PREFIX}skip\`, \`${DEFAULT_PREFIX}stop\`, \`${DEFAULT_PREFIX}pause\`, \`${DEFAULT_PREFIX}resume\`, \`${DEFAULT_PREFIX}queue\`, \`${DEFAULT_PREFIX}np\`, \`${DEFAULT_PREFIX}vol <0-150>\`, \`${DEFAULT_PREFIX}loop\`, \`${DEFAULT_PREFIX}shuffle\`, \`${DEFAULT_PREFIX}clear\`, \`${DEFAULT_PREFIX}remove <#>\``,
          COLORS.PRIMARY
        )
      );
      return true;
    }

    if (cmd === "ping") {
      await replyV2(buildNotice("Pong! 🏓", `WebSocket Ping: \`${message.client.ws.ping}ms\``, COLORS.SUCCESS));
      return true;
    }

    if (cmd === "botinfo" || cmd === "info") {
      const mem = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      const up = Math.floor(process.uptime());
      await replyV2(
        buildNotice(
          "Ormo Shop Manager — Info",
          `> **Prefix:** \`${DEFAULT_PREFIX}\`\n> **Uptime:** \`${Math.floor(up / 3600)}h ${Math.floor((up % 3600) / 60)}m\`\n> **Guilds:** \`${message.client.guilds.cache.size}\`\n> **Memory:** \`${mem} MB\``,
          COLORS.INFO
        )
      );
      return true;
    }

    // --- MUSIC (LAVALINK) ---
    if (cmd === "play" || cmd === "p") {
      if (!text) {
        await replyV2(buildNotice("Usage", `\`${DEFAULT_PREFIX}play <song name or URL>\``, COLORS.WARNING));
        return true;
      }
      const vc = member.voice?.channel;
      if (!vc) {
        await replyV2(buildNotice("Join Voice", "Join a voice channel first!", COLORS.WARNING));
        return true;
      }
      const tracks = await music.searchTracks(text);
      if (!tracks.length) {
        await replyV2(buildNotice("No Results", `No tracks found for **${text}**.`, COLORS.DANGER));
        return true;
      }
      const q = await music.ensurePlayer(message.client, guild, vc, channel);
      const track = tracks[0];
      q.queue.push(track);
      if (!q.current) {
        await music.playNext(message.client, guild.id);
      } else {
        await replyV2(
          buildNotice(
            "Added to Queue",
            `**${track.info?.title || "Track"}** (\`${music.formatDuration(track.info?.length)}\`) — position \`#${q.queue.length}\``,
            COLORS.SUCCESS
          )
        );
      }
      return true;
    }

    if (cmd === "skip" || cmd === "s") {
      const q = music.getQueue(guild.id);
      if (!q || !q.current) {
        await replyV2(buildNotice("Nothing Playing", "There is no track playing.", COLORS.WARNING));
        return true;
      }
      await q.player.stopTrack();
      await replyV2(buildNotice("Skipped ⏭️", "Skipped to the next track.", COLORS.INFO));
      return true;
    }

    if (cmd === "stop" || cmd === "dc" || cmd === "leave") {
      const stopped = await music.stopMusic(guild.id);
      await replyV2(
        buildNotice(
          stopped ? "Disconnected ⏹️" : "Not Connected",
          stopped ? "Cleared queue and left voice channel." : "I'm not in a voice channel.",
          stopped ? COLORS.DANGER : COLORS.WARNING
        )
      );
      return true;
    }

    if (cmd === "pause") {
      const q = music.getQueue(guild.id);
      if (!q || !q.current) return true;
      await q.player.setPaused(true);
      await replyV2(buildNotice("Paused ⏸️", "Playback paused.", COLORS.INFO));
      return true;
    }

    if (cmd === "resume") {
      const q = music.getQueue(guild.id);
      if (!q || !q.current) return true;
      await q.player.setPaused(false);
      await replyV2(buildNotice("Resumed ▶️", "Playback resumed.", COLORS.SUCCESS));
      return true;
    }

    if (cmd === "np" || cmd === "nowplaying") {
      const q = music.getQueue(guild.id);
      if (!q || !q.current) {
        await replyV2(buildNotice("Nothing Playing", "Use `!play <song>` to start music.", COLORS.WARNING));
        return true;
      }
      await replyV2(music.buildNowPlaying(q));
      return true;
    }

    if (cmd === "queue" || cmd === "q") {
      const q = music.getQueue(guild.id);
      if (!q || (!q.current && q.queue.length === 0)) {
        await replyV2(buildNotice("Empty Queue", "No tracks queued.", COLORS.INFO));
        return true;
      }
      const head = q.current
        ? `**Now:** ${q.current.info?.title} (\`${music.formatDuration(q.current.info?.length)}\`)\n\n`
        : "";
      const list = q.queue
        .slice(0, 10)
        .map((t, i) => `> \`${i + 1}.\` **${t.info?.title}** (\`${music.formatDuration(t.info?.length)}\`)`)
        .join("\n");
      await replyV2(
        buildNotice(`Queue (${q.queue.length} upcoming)`, head + (list || "_No more tracks._"), COLORS.PRIMARY)
      );
      return true;
    }

    if (cmd === "vol" || cmd === "volume") {
      const q = music.getQueue(guild.id);
      if (!q) return true;
      const v = Math.max(0, Math.min(150, Number(args[0])));
      if (!Number.isFinite(v)) {
        await replyV2(buildNotice("Volume", `Current volume: \`${q.volume}%\``, COLORS.INFO));
        return true;
      }
      q.volume = v;
      await q.player.setGlobalVolume(v);
      await replyV2(buildNotice("Volume Updated 🔊", `Set volume to \`${v}%\`.`, COLORS.SUCCESS));
      return true;
    }

    if (cmd === "loop") {
      const q = music.getQueue(guild.id);
      if (!q) return true;
      const order = ["off", "track", "queue"];
      q.loop = order[(order.indexOf(q.loop) + 1) % order.length];
      await replyV2(buildNotice("Loop Mode 🔁", `Loop set to **${q.loop.toUpperCase()}**.`, COLORS.INFO));
      return true;
    }

    if (cmd === "shuffle") {
      const q = music.getQueue(guild.id);
      if (!q || q.queue.length < 2) {
        await replyV2(buildNotice("Shuffle", "Need at least 2 tracks in queue to shuffle.", COLORS.WARNING));
        return true;
      }
      music.shuffleQueue(q);
      await replyV2(buildNotice("Shuffled 🔀", `Shuffled **${q.queue.length}** tracks.`, COLORS.SUCCESS));
      return true;
    }

    if (cmd === "clear") {
      const q = music.getQueue(guild.id);
      if (!q) return true;
      q.queue = [];
      await replyV2(buildNotice("Queue Cleared", "Removed all upcoming tracks.", COLORS.INFO));
      return true;
    }

    if (cmd === "remove") {
      const q = music.getQueue(guild.id);
      const idx = Number(args[0]) - 1;
      if (!q || !Number.isInteger(idx) || idx < 0 || idx >= q.queue.length) {
        await replyV2(buildNotice("Usage", `\`${DEFAULT_PREFIX}remove <queue number>\``, COLORS.WARNING));
        return true;
      }
      const [removed] = q.queue.splice(idx, 1);
      await replyV2(buildNotice("Removed", `Removed **${removed.info?.title || "track"}**.`, COLORS.SUCCESS));
      return true;
    }

    // --- PUBLIC SHOP COMMANDS ---
    const config = await db.getConfig(guild.id);

    if (cmd === "buy" || cmd === "catalog") {
      await db.ensureSeededCatalog(guild.id);
      const [categories, services] = await Promise.all([
        db.getCategories(guild.id),
        db.getServices(guild.id),
      ]);
      await replyV2(buildCatalogPanel(config, categories, services, "all"));
      return true;
    }

    if (cmd === "myorders" || cmd === "orders") {
      const [tickets, orders] = await Promise.all([
        db.getUserTickets(guild.id, author.id),
        db.getUserOrders(guild.id, author.id),
      ]);
      await replyV2(buildMyOrdersPanel(config, tickets, orders));
      return true;
    }

    if (cmd === "legit") {
      const stats = await db.getLegitStats(guild.id);
      await replyV2(buildLegitPanel(config, stats));
      return true;
    }

    if (cmd === "vouch") {
      const rating = Number(args.shift());
      const rest = args.join(" ");
      const [item, comment] = rest.split("|").map((s) => s?.trim());
      if (!rating || rating < 1 || rating > 5 || !item || !comment) {
        await replyV2(
          buildNotice("Usage", `\`${DEFAULT_PREFIX}vouch <1-5> <item> | <comment>\``, COLORS.WARNING)
        );
        return true;
      }
      const vouch = await db.addVouch({ guild_id: guild.id, user_id: author.id, rating, item, comment });
      await replyV2(buildVouchCard(config, vouch, author));
      return true;
    }

    // --- STAFF COMMANDS ---
    if (!isStaff(member, config)) return false;

    if (cmd === "stats") {
      const stats = await db.getShopStats(guild.id);
      await replyV2(buildStatsPanel(config, stats));
      return true;
    }

    // Normal message type (NOT Components V2)
    if (cmd === "say") {
      if (!text) return true;
      await message.delete().catch(() => {});
      await channel.send({ content: text });
      return true;
    }

    // Sticky note — normal message type (NOT Components V2)
    if (cmd === "sticky") {
      if (!text) {
        await replyV2(buildNotice("Usage", `\`${DEFAULT_PREFIX}sticky <message>\` or \`${DEFAULT_PREFIX}sticky off\``, COLORS.WARNING));
        return true;
      }
      if (text.toLowerCase() === "off" || text.toLowerCase() === "remove") {
        const existing = await db.getSticky(channel.id);
        if (existing?.last_message_id) await channel.messages.delete(existing.last_message_id).catch(() => {});
        await db.removeSticky(channel.id);
        if (stickyCache) stickyCache.set(channel.id, null);
        await replyV2(buildNotice("Sticky Removed", `Removed sticky note from <#${channel.id}>.`, COLORS.SUCCESS));
        return true;
      }
      const existing = await db.getSticky(channel.id);
      if (existing?.last_message_id) await channel.messages.delete(existing.last_message_id).catch(() => {});
      const sent = await channel.send({ content: text });
      const saved = await db.setSticky(guild.id, channel.id, text, author.id, sent.id);
      if (stickyCache) stickyCache.set(channel.id, saved);
      await message.delete().catch(() => {});
      return true;
    }

    if (cmd === "announce") {
      if (!text) return true;
      await message.delete().catch(() => {});
      await channel.send({ content: text });
      return true;
    }

    if (cmd === "ticketpanel") {
      await channel.send(v2Payload(buildTicketPanel(config)));
      return true;
    }
    if (cmd === "catalogpanel") {
      await db.ensureSeededCatalog(guild.id);
      const [categories, services] = await Promise.all([db.getCategories(guild.id), db.getServices(guild.id)]);
      await channel.send(v2Payload(buildCatalogPanel(config, categories, services, "all")));
      return true;
    }
    if (cmd === "agedpanel") {
      await channel.send(v2Payload(buildAgedAccsPanel(config)));
      return true;
    }
    if (cmd === "rolespanel") {
      await channel.send(v2Payload(buildAutoRolePanel(config)));
      return true;
    }
    if (cmd === "refundpanel") {
      await channel.send(v2Payload(buildRefundPolicyPanel(config)));
      return true;
    }
    if (cmd === "legitpanel") {
      const stats = await db.getLegitStats(guild.id);
      await channel.send(v2Payload(buildLegitPanel(config, stats)));
      return true;
    }
    if (cmd === "legitvotes" || cmd === "legitmanage") {
      const votes = await db.getLegitVotes(guild.id);
      await channel.send(v2Payload(buildLegitAdminPanel(config, votes)));
      return true;
    }

    // --- MODERATION ---
    if (cmd === "ban") {
      const target = message.mentions.members.first() || (args[0] ? await guild.members.fetch(args[0]).catch(() => null) : null);
      if (!target) {
        await replyV2(buildNotice("Usage", `\`${DEFAULT_PREFIX}ban @user [reason]\``, COLORS.WARNING));
        return true;
      }
      const reason = args.slice(1).join(" ") || "No reason provided";
      await target.ban({ reason });
      await replyV2(buildNotice("Member Banned", `Banned <@${target.id}> — ${reason}`, COLORS.DANGER));
      return true;
    }
    if (cmd === "unban") {
      if (!args[0]) return true;
      await guild.members.unban(args[0], args.slice(1).join(" ") || "Unbanned");
      await replyV2(buildNotice("Member Unbanned", `Unbanned \`${args[0]}\`.`, COLORS.SUCCESS));
      return true;
    }
    if (cmd === "kick") {
      const target = message.mentions.members.first();
      if (!target) return true;
      const reason = args.slice(1).join(" ") || "No reason provided";
      await target.kick(reason);
      await replyV2(buildNotice("Member Kicked", `Kicked <@${target.id}> — ${reason}`, COLORS.WARNING));
      return true;
    }
    if (cmd === "timeout" || cmd === "mute") {
      const target = message.mentions.members.first();
      const mins = Number(args[1] || 10);
      if (!target) return true;
      const reason = args.slice(2).join(" ") || "No reason provided";
      await target.timeout(mins * 60 * 1000, reason);
      await replyV2(buildNotice("Timed Out", `Timed out <@${target.id}> for **${mins}m** — ${reason}`, COLORS.WARNING));
      return true;
    }
    if (cmd === "untimeout" || cmd === "unmute") {
      const target = message.mentions.members.first();
      if (!target) return true;
      await target.timeout(null);
      await replyV2(buildNotice("Timeout Removed", `Removed timeout from <@${target.id}>.`, COLORS.SUCCESS));
      return true;
    }
    if (cmd === "purge" || cmd === "clearmsgs") {
      const amt = Math.max(1, Math.min(100, Number(args[0] || 10)));
      const deleted = await channel.bulkDelete(amt, true);
      const m = await channel.send(v2Payload(buildNotice("Purged", `Deleted **${deleted.size}** messages.`, COLORS.SUCCESS)));
      setTimeout(() => m.delete().catch(() => {}), 4000);
      return true;
    }
    if (cmd === "lock") {
      await channel.permissionOverwrites.edit(guild.roles.everyone.id, { SendMessages: false });
      await replyV2(buildNotice("Locked 🔒", `Locked <#${channel.id}>.`, COLORS.DANGER));
      return true;
    }
    if (cmd === "unlock") {
      await channel.permissionOverwrites.edit(guild.roles.everyone.id, { SendMessages: null });
      await replyV2(buildNotice("Unlocked 🔓", `Unlocked <#${channel.id}>.`, COLORS.SUCCESS));
      return true;
    }
    if (cmd === "slowmode") {
      const sec = Math.max(0, Math.min(21600, Number(args[0] || 0)));
      await channel.setRateLimitPerUser(sec);
      await replyV2(buildNotice("Slowmode", sec === 0 ? "Disabled." : `Set to **${sec}s**.`, COLORS.INFO));
      return true;
    }
    if (cmd === "warn") {
      const target = message.mentions.users.first();
      const reason = args.slice(1).join(" ") || "No reason provided";
      if (!target) return true;
      const w = await db.addWarning(guild.id, target.id, author.id, reason);
      await replyV2(buildNotice("Warned", `Warned <@${target.id}> (\`#${w.id}\`) — ${reason}`, COLORS.WARNING));
      return true;
    }
    if (cmd === "warnings") {
      const target = message.mentions.users.first() || author;
      const list = await db.getWarnings(guild.id, target.id);
      const lines = list.map((w) => `> \`#${w.id}\` ${w.reason}`).join("\n");
      await replyV2(buildNotice(`Warnings — ${target.username}`, lines || "_Clean record!_", COLORS.INFO));
      return true;
    }
    if (cmd === "clearwarns") {
      const target = message.mentions.users.first();
      if (!target) return true;
      await db.clearWarnings(guild.id, target.id);
      await replyV2(buildNotice("Warnings Cleared", `Cleared warnings for <@${target.id}>.`, COLORS.SUCCESS));
      return true;
    }

    return false;
  } catch (err) {
    console.error("[ormo-prefix] Error:", err);
    await replyV2(
      buildNotice("Error", `\`\`\`\n${String(err.message || err).slice(0, 250)}\n\`\`\``, COLORS.DANGER)
    ).catch(() => {});
    return true;
  }
}

module.exports = { handlePrefixCommand, DEFAULT_PREFIX };
