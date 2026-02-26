import { Bot, InlineKeyboard, Keyboard, webhookCallback } from "grammy";

export default {
  async fetch(request, env) {
    if (request.method === "POST") {
      const bot = new Bot(env.BOT_TOKEN);

      // --- ቋንቋዎች (Localization) ---
      const strings = {
        en: {
          welcome: "Welcome! Please choose your language:",
          request_contact: "Please share your phone number to complete registration.",
          contact_button: "Share Phone Number 📱",
          search_searching: "🔍 Searching for answers...",
          search_no_result: "❌ No results found.",
          broadcast_prompt: "Send the media/text you want to broadcast (Reply to this).",
          broadcast_done: "✅ Sent to {count} users.",
          reg_success: "✅ Registration successful!"
        },
        am: {
          welcome: "እንኳን ደህና መጡ! እባክዎን ቋንቋ ይምረጡ፦",
          request_contact: "እባክዎን ምዝገባውን ለማጠናቀቅ ስልክ ቁጥርዎን ያጋሩ።",
          contact_button: "ስልክ ቁጥር ያጋሩ 📱",
          search_searching: "🔍 በመፈለግ ላይ...",
          search_no_result: "❌ ምንም ውጤት አልተገኘም።",
          broadcast_prompt: "ለማስተላለፍ የሚፈልጉትን መረጃ ይላኩ (ለዚህ መልዕክት Reply ያድርጉ)።",
          broadcast_done: "✅ ለ {count} ተጠቃሚዎች ተልኳል።",
          reg_success: "✅ ምዝገባው ተጠናቋል!"
        },
        or: {
          welcome: "Baga nagaan dhuftan! Maaloo afaan keessan filadhaa:",
          request_contact: "Maaloo galmee xumuruuf lakkoofsa bilbilaa keessan nuuf qoodaa.",
          contact_button: "Lakkoofsa Bilbilaa Qoodi 📱",
          search_searching: "🔍 Barbaadaa jira...",
          search_no_result: "❌ Oofni hin argamne.",
          broadcast_prompt: "Ergaa dabarsuu barbaaddan ergaa.",
          broadcast_done: "✅ Namoota {count} tti ergameera.",
          reg_success: "✅ Galmeen xumurameera!"
        }
      };

      // User Data አምጭ
      const getUser = async (id) => {
        const { results } = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).run();
        return results[0] || null;
      };

      // /start ትዕዛዝ
      bot.command("start", async (ctx) => {
        const keyboard = new InlineKeyboard()
          .text("Amharic 🇪🇹", "lang_am")
          .text("Afan Oromo 🇪🇹", "lang_or")
          .text("English 🇺🇸", "lang_en");
        await ctx.reply(strings.en.welcome, { reply_markup: keyboard });
      });

      // ቋንቋ ሲመረጥ
      bot.callbackQuery(/lang_(.+)/, async (ctx) => {
        const lang = ctx.match[1];
        await env.DB.prepare("INSERT OR REPLACE INTO users (id, username, language) VALUES (?, ?, ?)")
          .bind(ctx.from.id, ctx.from.username || "User", lang).run();
        
        const contactBtn = new Keyboard().requestContact(strings[lang].contact_button).oneTime().resized();
        await ctx.reply(strings[lang].request_contact, { reply_markup: contactBtn });
        await ctx.answerCallbackQuery();
      });

      // ስልክ ቁጥር ሲላክ
      bot.on("message:contact", async (ctx) => {
        await env.DB.prepare("UPDATE users SET phone_number = ? WHERE id = ?")
          .bind(ctx.message.contact.phone_number, ctx.from.id).run();
        const user = await getUser(ctx.from.id);
        await ctx.reply(strings[user?.language || "en"].reg_success, { reply_markup: { remove_keyboard: true } });
      });

      // Broadcast ትዕዛዝ
      bot.command("broadcast", async (ctx) => {
        if (ctx.from.id.toString() !== env.ADMIN_ID) return;
        await ctx.reply("📢 " + strings.en.broadcast_prompt);
      });

      // መልዕክቶችን ማስተናገጃ
      bot.on("message", async (ctx) => {
        const user = await getUser(ctx.from.id);
        const lang = user?.language || "en";
        const isAdmin = ctx.from.id.toString() === env.ADMIN_ID;

        // Broadcast አፈፃፀም
        if (isAdmin && ctx.message.reply_to_message?.text?.includes("broadcast")) {
          const { results } = await env.DB.prepare("SELECT id FROM users").all();
          let count = 0;
          for (const u of results) {
            try {
              await ctx.api.copyMessage(u.id, ctx.chat.id, ctx.message.message_id);
              count++;
            } catch (e) {}
          }
          return ctx.reply(strings[lang].broadcast_done.replace("{count}", count));
        }

        // AI Search (Serper.dev)
        if (ctx.message.text && !ctx.message.text.startsWith("/")) {
          await ctx.reply(strings[lang].search_searching);
          try {
            const res = await fetch("https://google.serper.dev/search", {
              method: "POST",
              headers: { "X-API-KEY": env.SERPER_API_KEY, "Content-Type": "application/json" },
              body: JSON.stringify({ q: ctx.message.text, gl: "et" })
            });
            const data = await res.json();
            const resultText = data.organic?.slice(0, 3).map(i => `📌 *${i.title}*\n📖 ${i.snippet}\n🔗 [Read More](${i.link})`).join("\n\n");
            await ctx.reply(resultText || strings[lang].search_no_result, { parse_mode: "Markdown" });
          } catch (e) {
            await ctx.reply("Error occurred during search.");
          }
        }
      });

      return webhookCallback(bot, "cloudflare-workers")(request);
    }
    return new Response("Bot is running!");
  }
};
          
