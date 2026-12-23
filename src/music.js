const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
} = require("discord.js");
const { Shoukaku, Connectors } = require("shoukaku");
const { COLORS, SHOP_FOOTER } = require("./config");

const LAVALINK_HOST = process.env.LAVALINK_HOST || "vir-2.visihost.in";
const LAVALINK_PORT = process.env.LAVALINK_PORT || "2501";
const LAVALINK_PASSWORD = process.env.LAVALINK_PASSWORD || "foryouallniggos/kyokatools";
const LAVALINK_SECURE = String(process.env.LAVALINK_SECURE || "false").toLowerCase() === "true";

const NODES = [
  {
    name: "kyoka-lavalink",
    url: `${LAVALINK_HOST}:${LAVALINK_PORT}`,
    auth: LAVALINK_PASSWORD,
    secure: LAVALINK_SECURE,
  },
];

// guildId -> { player, queue: [], current: null, textChannelId, loop: 'off'|'track'|'queue', volume: 80, playingMsgId: null }
const queues = new Map();
let shoukaku = null;

function formatDuration(ms) {
  if (!ms || !Number.isFinite(ms)) return "LIVE";
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function progressBar(pos, len, size = 14) {
  if (!len || !Number.isFinite(len) || len <= 0) return "▬▬▬▬▬▬▬▬▬▬▬▬▬▬ LIVE";
  const ratio = Math.max(0, Math.min(1, pos / len));
  const idx = Math.round(ratio * size);
  return "▬".repeat(idx) + "🔘" + "▬".repeat(Math.max(0, size - idx));
}

function initMusic(client) {
  shoukaku = new Shoukaku(new Connectors.DiscordJS(client), NODES, {
    resume: true,
    resumeTimeout: 30,
    reconnectTries: 5,
    reconnectInterval: 5,
    restTimeout: 10000,
    userAgent: "OrmoShopManager/1.0",
  });

  shoukaku.on("ready", (name) => {
    console.log(`[ormo-music] Lavalink node "${name}" connected.`);
  });
  shoukaku.on("error", (name, err) => {
    console.error(`[ormo-music] Lavalink node "${name}" error:`, err?.message || err);
  });
  shoukaku.on("disconnect", (name, count) => {
    console.warn(`[ormo-music] Lavalink node "${name}" disconnected (retries: ${count}).`);
  });

  return shoukaku;
}

function getNode() {
  if (!shoukaku) throw new Error("Music engine not initialized.");
  const node = shoukaku.options.nodeResolver(shoukaku.nodes);
  if (!node) throw new Error("No Lavalink node available right now.");
  return node;
}

function getQueue(guildId) {
  return queues.get(guildId) || null;
}

function buildNowPlaying(q) {
  const track = q.current;
  const info = track?.info || {};
  const title = info.title || "Unknown Track";
  const author = info.author || "Unknown Artist";
  const len = info.length || 0;
  const pos = q.player?.position || 0;
  const paused = q.player?.paused ? "⏸️ Paused" : "▶️ Playing";

  return new ContainerBuilder()
    .setAccentColor(COLORS.PRIMARY)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `### 🎵 ${paused}\n` +
          `**[${title}](${info.uri || "https://discord.com"})**\n` +
          `> 👤 **Artist:** ${author}  •  ⏱️ \`${formatDuration(pos)} / ${formatDuration(len)}\`\n` +
          `> \`${progressBar(pos, len)}\`\n` +
          `> 🔊 Vol: \`${q.volume}%\`  •  🔁 Loop: \`${q.loop.toUpperCase()}\`  •  📜 Queue: \`${q.queue.length}\``
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("ormo:m_pause").setEmoji("⏯️").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId("ormo:m_skip").setEmoji("⏭️").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ormo:m_loop").setEmoji("🔁").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ormo:m_shuffle").setEmoji("🔀").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("ormo:m_stop").setEmoji("⏹️").setStyle(ButtonStyle.Danger)
      )
    )
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${SHOP_FOOTER} • Lavalink Music`));
}

async function ensurePlayer(client, guild, voiceChannel, textChannel) {
  let q = queues.get(guild.id);
  if (q && q.player) return q;

  const player = await shoukaku.joinVoiceChannel({
    guildId: guild.id,
    channelId: voiceChannel.id,
    shardId: guild.shardId || 0,
    deaf: true,
  });

  q = {
    guildId: guild.id,
    player,
    queue: [],
    current: null,
    textChannelId: textChannel.id,
    loop: "off",
    volume: 80,
    playingMsgId: null,
  };
  queues.set(guild.id, q);

  await player.setGlobalVolume(q.volume);

  player.on("end", async (data) => {
    if (data?.reason === "replaced") return;
    const state = queues.get(guild.id);
    if (!state) return;
    if (state.loop === "track" && state.current) {
      state.queue.unshift(state.current);
    } else if (state.loop === "queue" && state.current) {
      state.queue.push(state.current);
    }
    state.current = null;
    await playNext(client, guild.id);
  });

  player.on("exception", (err) => {
    console.error("[ormo-music] Track exception:", err?.exception?.message || err);
  });

  player.on("closed", () => {
    queues.delete(guild.id);
  });

  return q;
}

async function playNext(client, guildId) {
  const q = queues.get(guildId);
  if (!q) return;
  const next = q.queue.shift();
  if (!next) {
    q.current = null;
    return;
  }
  q.current = next;
  await q.player.playTrack({ track: { encoded: next.encoded } });
  const ch = await client.channels.fetch(q.textChannelId).catch(() => null);
  if (ch) {
    const msg = await ch.send({
      components: [buildNowPlaying(q)],
      flags: 32768, // MessageFlags.IsComponentsV2
    }).catch(() => null);
    if (msg) q.playingMsgId = msg.id;
  }
}

async function searchTracks(query) {
  const node = getNode();
  const identifier = /^https?:\/\//i.test(query) ? query : `ytsearch:${query}`;
  const res = await node.rest.resolve(identifier);
  if (!res) return [];
  if (res.loadType === "track") return [res.data];
  if (res.loadType === "search") return res.data || [];
  if (res.loadType === "playlist") return res.data?.tracks || [];
  return [];
}

async function stopMusic(guildId) {
  const q = queues.get(guildId);
  if (!q) return false;
  q.queue = [];
  q.current = null;
  queues.delete(guildId);
  try {
    await shoukaku.leaveVoiceChannel(guildId);
  } catch {}
  return true;
}

function shuffleQueue(q) {
  for (let i = q.queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [q.queue[i], q.queue[j]] = [q.queue[j], q.queue[i]];
  }
}

module.exports = {
  initMusic,
  getQueue,
  ensurePlayer,
  playNext,
  searchTracks,
  stopMusic,
  shuffleQueue,
  buildNowPlaying,
  formatDuration,
};
