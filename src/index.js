require("dotenv").config();
const http = require("http");
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
} = require("discord.js");
const { PORT, COLORS } = require("./config");
const { commands, executeCommand } = require("./commands");
const db = require("./db");
const music = require("./music");
const { handlePrefixCommand } = require("./prefix");
const {
  handleButton,
  handleSelectMenu,
  handleModal,
} = require("./handlers/interactions");
const { v2Ephemeral, buildNotice } = require("./ui");

// Per-channel debounce timers for sticky notes (normal messages, NOT Components V2)
const stickyTimers = new Map();
const stickyCache = new Map();

const token =
  process.env.DISCORD_TOKEN ||
  process.env.DISCORD_BOT_TOKEN ||
  process.env.BOT_TOKEN ||
  process.env.TOKEN;

if (!token) {
  console.error("[ormo-shop] ERROR: Missing DISCORD_TOKEN in environment.");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
});

music.initMusic(client);

client.once("ready", async () => {
  console.log(`[ormo-shop] Logged in as ${client.user.tag} (${client.guilds.cache.size} guilds)`);

  try {
    const rest = new REST({ version: "10" }).setToken(token);
    const body = commands.map((c) => c.toJSON());
    const guildId = process.env.GUILD_ID;

    if (guildId) {
      await rest.put(Routes.applicationGuildCommands(client.user.id, guildId), { body });
      console.log(`[ormo-shop] Registered ${body.length} guild slash commands for ${guildId}.`);
    } else {
      await rest.put(Routes.applicationCommands(client.user.id), { body });
      console.log(`[ormo-shop] Registered ${body.length} global slash commands.`);
    }
  } catch (err) {
    console.error("[ormo-shop] Failed to register slash commands:", err);
  }
});

client.on("messageCreate", async (message) => {
  if (!message.guild || message.author.bot) return;

  // Handle prefix commands first
  const handled = await handlePrefixCommand(message, { stickyCache });
  if (handled) return;

  const channelId = message.channel.id;

  let sticky = stickyCache.get(channelId);
  if (sticky === undefined) {
    try {
      sticky = await db.getSticky(channelId);
      stickyCache.set(channelId, sticky || null);
    } catch {
      return;
    }
  }
  if (!sticky) return;

  if (stickyTimers.has(channelId)) clearTimeout(stickyTimers.get(channelId));
  stickyTimers.set(
    channelId,
    setTimeout(async () => {
      stickyTimers.delete(channelId);
      try {
        const latest = stickyCache.get(channelId);
        if (!latest) return;
        if (latest.last_message_id) {
          await message.channel.messages.delete(latest.last_message_id).catch(() => {});
        }
        // Normal message type (NOT Components V2)
        const sent = await message.channel.send({ content: latest.content });
        latest.last_message_id = sent.id;
        stickyCache.set(channelId, latest);
        await db.updateStickyMessageId(channelId, sent.id).catch(() => {});
      } catch (err) {
        console.error("[ormo-sticky] Error refreshing sticky:", err.message);
      }
    }, 2500)
  );
});

client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      await executeCommand(interaction, { stickyCache });
    } else if (interaction.isButton()) {
      await handleButton(interaction);
    } else if (interaction.isStringSelectMenu() || interaction.isUserSelectMenu()) {
      await handleSelectMenu(interaction);
    } else if (interaction.isModalSubmit()) {
      await handleModal(interaction);
    }
  } catch (err) {
    console.error("[ormo-shop] Interaction error:", err);
    const payload = v2Ephemeral(
      buildNotice("Something Went Wrong", `\`\`\`\n${String(err.message || err).slice(0, 300)}\n\`\`\``, COLORS.DANGER)
    );
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(payload).catch(() => {});
    } else {
      await interaction.reply(payload).catch(() => {});
    }
  }
});

// Lightweight health check server for Kyoka Ecosystem / Supervisor
http
  .createServer((req, res) => {
    if (req.url === "/health" || req.url === "/") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          service: "ormo-shop-manager",
          status: "ok",
          uptime: Math.floor(process.uptime()),
          ready: client.isReady(),
          guilds: client.guilds?.cache?.size || 0,
        })
      );
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  })
  .listen(PORT, "0.0.0.0", () => {
    console.log(`[ormo-shop] Health server listening on port ${PORT}`);
  });

process.on("unhandledRejection", (err) => console.error("[ormo-shop] Unhandled rejection:", err));
process.on("uncaughtException", (err) => console.error("[ormo-shop] Uncaught exception:", err));

client.login(token);
