import TelegramBot from "node-telegram-bot-api";
import axios from "axios";
import crypto from "crypto";
import geoip from "geoip-lite";
import fs from "fs";

const TOKEN = process.env.BOT_TOKEN;
const OWNER_ID = parseInt(process.env.OWNER_ID);
const CONFIG_FILE = "vless_config.json";

const bot = new TelegramBot(TOKEN, { polling: true });

// Типы защиты
const PROTOCOLS = {
  reality: "Reality",
  ws: "WebSocket",
  tls: "TLS",
  tcp: "TCP",
};

// Загрузка конфига
function loadConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
  }
  return { vpsIp: null, vpsPort: 443, uuid: crypto.randomUUID() };
}

function saveConfig(config) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

// Получение IP сервера
async function getServerIP() {
  try {
    const response = await axios.get("https://api.ipify.org?format=json", {
      timeout: 5000,
    });
    return response.data.ip;
  } catch {
    return "Unknown";
  }
}

// Получение страны по IP
function getCountryByIP(ip) {
  const geo = geoip.lookup(ip);
  return geo ? geo.country : "Unknown";
}

// Генерация VLESS ссылки
function generateVLESS(config, protocol) {
  const { vpsIp, vpsPort, uuid } = config;
  const protocolLower = protocol.toLowerCase();

  let params = `security=${protocolLower}`;

  if (protocolLower === "reality") {
    params += `&pbk=${crypto
      .randomBytes(32)
      .toString("base64")
      .replace(/=/g, "")}`;
  } else if (protocolLower === "ws") {
    params += `&path=/vless&host=${vpsIp}`;
  }

  const vlessLink = `vless://${uuid}@${vpsIp}:${vpsPort}?${params}#VLESS-${protocolLower.toUpperCase()}`;
  return Buffer.from(vlessLink).toString("base64");
}

// Клавиатуры
function getMainKeyboard() {
  return {
    inline_keyboard: [
      [
        {
          text: "⚙️ Admin Panel",
          callback_data: "admin_panel",
          icon_custom_emoji_id: "5870982283724328568",
        },
      ],
      [
        {
          text: "ℹ️ Info",
          callback_data: "info",
          icon_custom_emoji_id: "6028435952299413210",
        },
      ],
    ],
  };
}

function getAdminKeyboard() {
  return {
    inline_keyboard: [
      [
        {
          text: "🔧 Set VPS IP",
          callback_data: "set_ip",
          icon_custom_emoji_id: "5870982283724328568",
        },
      ],
      [
        {
          text: "🎁 Generate VLESS",
          callback_data: "gen_select",
          icon_custom_emoji_id: "6032644646587338669",
        },
      ],
      [
        {
          text: "◀️ Back",
          callback_data: "back_main",
          icon_custom_emoji_id: "5963103826075456248",
        },
      ],
    ],
  };
}

function getProtocolKeyboard() {
  return {
    inline_keyboard: [
      [
        {
          text: "🔐 Reality",
          callback_data: "proto_reality",
          icon_custom_emoji_id: "6037249452824072506",
        },
      ],
      [
        {
          text: "🌐 WebSocket",
          callback_data: "proto_ws",
          icon_custom_emoji_id: "6039450962865688331",
        },
      ],
      [
        {
          text: "🔒 TLS",
          callback_data: "proto_tls",
          icon_custom_emoji_id: "6037249452824072506",
        },
      ],
      [
        {
          text: "📡 TCP",
          callback_data: "proto_tcp",
          icon_custom_emoji_id: "5963103826075456248",
        },
      ],
      [
        {
          text: "◀️ Back",
          callback_data: "admin_panel",
          icon_custom_emoji_id: "5963103826075456248",
        },
      ],
    ],
  };
}

// Обработчики
bot.onText(/\/start/, async (msg) => {
  if (msg.from.id !== OWNER_ID) {
    return bot.sendMessage(
      msg.chat.id,
      "❌ <b>Access Denied</b>",
      { parse_mode: "HTML" }
    );
  }

  bot.editMessageText(
    "<b><tg-emoji emoji-id=\"6032644646587338669\">🎁</tg-emoji> VLESS Generator Bot</b>\n\nВыбери действие:",
    {
      chat_id: msg.chat.id,
      message_id: msg.message_id,
      parse_mode: "HTML",
      reply_markup: getMainKeyboard(),
    }
  ).catch(() => {
    bot.sendMessage(
      msg.chat.id,
      "<b><tg-emoji emoji-id=\"6032644646587338669\">🎁</tg-emoji> VLESS Generator Bot</b>\n\nВыбери действие:",
      {
        parse_mode: "HTML",
        reply_markup: getMainKeyboard(),
      }
    );
  });
});

bot.on("callback_query", async (query) => {
  if (query.from.id !== OWNER_ID) {
    return bot.answerCallbackQuery(query.id, "❌ Access Denied", true);
  }

  const config = loadConfig();

  if (query.data === "admin_panel") {
    const ip = config.vpsIp || "Not set";
    const country = config.vpsIp ? getCountryByIP(config.vpsIp) : "Unknown";

    const text = `<b><tg-emoji emoji-id="5870982283724328568">⚙️</tg-emoji> Admin Panel</b>\n\n📍 <b>VPS IP:</b> ${ip}\n🌍 <b>Country:</b> ${country}\n🔑 <b>UUID:</b> <code>${config.uuid}</code>\n🔌 <b>Port:</b> ${config.vpsPort}`;

    bot.editMessageText(text, {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
      parse_mode: "HTML",
      reply_markup: getAdminKeyboard(),
    });
  } else if (query.data === "set_ip") {
    bot.editMessageText(
      "<b>Отправь IP адрес VPS:</b>",
      {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        parse_mode: "HTML",
      }
    );

    bot.once("message", (msg) => {
      if (/^(\d{1,3}\.){3}\d{1,3}$/.test(msg.text)) {
        config.vpsIp = msg.text;
        saveConfig(config);
        bot.sendMessage(
          msg.chat.id,
          `<b>✅ IP установлен:</b> <code>${msg.text}</code>\n🌍 <b>Страна:</b> ${getCountryByIP(msg.text)}`,
          { parse_mode: "HTML", reply_markup: getAdminKeyboard() }
        );
      } else {
        bot.sendMessage(msg.chat.id, "❌ Неверный формат IP");
      }
    });
  } else if (query.data === "gen_select") {
    bot.editMessageText(
      "<b>Выбери тип защиты:</b>",
      {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        parse_mode: "HTML",
        reply_markup: getProtocolKeyboard(),
      }
    );
  } else if (query.data.startsWith("proto_")) {
    const protocol = query.data.replace("proto_", "");

    if (!config.vpsIp) {
      return bot.answerCallbackQuery(
        query.id,
        "❌ Сначала установи IP VPS",
        true
      );
    }

    const vlessBase64 = generateVLESS(config, protocol);
    const protocolName = PROTOCOLS[protocol] || protocol.toUpperCase();

    const text = `<b><tg-emoji emoji-id="6032644646587338669\">🎁</tg-emoji> VLESS Link Generated</b>\n\n🔐 <b>Protocol:</b> ${protocolName}\n📍 <b>IP:</b> <code>${config.vpsIp}</code>\n🌍 <b>Country:</b> ${getCountryByIP(config.vpsIp)}\n\n<b>Link (Base64):</b>\n<code>${vlessBase64}</code>`;

    bot.editMessageText(text, {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "📋 Copy Link",
              callback_data: "gen_select",
              icon_custom_emoji_id: "5870752783874246579",
            },
          ],
          [
            {
              text: "◀️ Back",
              callback_data: "admin_panel",
              icon_custom_emoji_id: "5963103826075456248",
            },
          ],
        ],
      },
    });
  } else if (query.data === "info") {
    const config = loadConfig();
    const ip = config.vpsIp || "Not set";

    const text = `<b><tg-emoji emoji-id="6028435952299413210">ℹ️</tg-emoji> Information</b>\n\n🤖 <b>Bot Version:</b> 1.0\n🔐 <b>Protocols Supported:</b> Reality, WS, TLS, TCP\n📍 <b>Current VPS:</b> ${ip}\n\n<b>Docs:</b> VLESS Protocol Guide`;

    bot.editMessageText(text, {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "◀️ Back",
              callback_data: "back_main",
              icon_custom_emoji_id: "5963103826075456248",
            },
          ],
        ],
      },
    });
  } else if (
    query.data === "back_main" ||
    (query.data === "admin_panel" && !query.data.startsWith("proto_"))
  ) {
    bot.editMessageText(
      "<b><tg-emoji emoji-id=\"6032644646587338669\">🎁</tg-emoji> VLESS Generator Bot</b>\n\nВыбери действие:",
      {
        chat_id: query.message.chat.id,
        message_id: query.message.message_id,
        parse_mode: "HTML",
        reply_markup: getMainKeyboard(),
      }
    );
  }

  bot.answerCallbackQuery(query.id);
});

console.log("✅ Bot started");
