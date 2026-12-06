// Social media through each platform's official API, with accounts the user connects themselves
// (OAuth or a token they create in the platform's developer settings). Posting, scheduling,
// deleting, reading analytics and comments, and replying: this server never creates accounts on any platform.
import { createHash, randomBytes } from "node:crypto";
import { readSecrets, readServerState, updateSecrets, userFromToken, writeServerState } from "./store.mjs";

const PLATFORMS = ["x", "facebook", "instagram", "linkedin", "youtube", "telegram", "reddit"];
const GRAPH = "https://graph.facebook.com/v21.0";
const UA = "ALLORA/1.0 (self-hosted agent)";

async function call(url, init = {}) {
  const response = await fetch(url, { ...init, headers: { "User-Agent": UA, ...init.headers } });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text.slice(0, 500) };
  }
  if (!response.ok) {
    const message = body?.error?.message || body?.detail || body?.message || body?.description || JSON.stringify(body).slice(0, 300);
    throw new Error(`${new URL(url).host} ${response.status}: ${message}`);
  }
  return body;
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const form = (fields) => new URLSearchParams(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null && v !== ""));

// OAuth apps are the operator's: DEVTOOLS_<PLATFORM>_CLIENT_ID / _CLIENT_SECRET on the server.
const OAUTH = {
  x: {
    authorize: "https://x.com/i/oauth2/authorize",
    token: "https://api.x.com/2/oauth2/token",
    scope: "tweet.read tweet.write users.read offline.access",
    pkce: true,
    basicAuth: true,
  },
  linkedin: {
    authorize: "https://www.linkedin.com/oauth/v2/authorization",
    token: "https://www.linkedin.com/oauth/v2/accessToken",
    scope: "openid profile w_member_social",
  },
  youtube: {
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.force-ssl",
    pkce: true,
    extra: { access_type: "offline", prompt: "consent" },
  },
  reddit: {
    authorize: "https://www.reddit.com/api/v1/authorize",
    token: "https://www.reddit.com/api/v1/access_token",
    scope: "identity submit read edit history",
    basicAuth: true,
    extra: { duration: "permanent" },
  },
  facebook: {
    authorize: "https://www.facebook.com/v21.0/dialog/oauth",
    token: `${GRAPH}/oauth/access_token`,
    scope: "pages_show_list,pages_manage_posts,pages_read_engagement,pages_read_user_content,pages_manage_engagement,read_insights,instagram_basic,instagram_content_publish,instagram_manage_insights,instagram_manage_comments,business_management",
  },
};
OAUTH.instagram = OAUTH.facebook;

const appKey = (platform) => (platform === "instagram" ? "FACEBOOK" : platform.toUpperCase());

function oauthApp(platform) {
  const key = appKey(platform);
  const id = process.env[`DEVTOOLS_${key}_CLIENT_ID`];
  const secret = process.env[`DEVTOOLS_${key}_CLIENT_SECRET`];
  return id && secret ? { id, secret } : null;
}

const pending = new Map(); // state -> { token, platform, verifier, redirect }

export function oauthStart(bearerToken, platform, redirect) {
  const config = OAUTH[platform];
  const app = oauthApp(platform);
  if (!config || !app) return null;
  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("base64url");
  pending.set(state, { token: bearerToken, platform, verifier, redirect, at: Date.now() });
  const params = {
    response_type: "code",
    client_id: app.id,
    redirect_uri: redirect,
    scope: config.scope,
    state,
    ...config.extra,
    ...(config.pkce
      ? { code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }
      : {}),
  };
  return `${config.authorize}?${form(params)}`;
}

/** The OAuth redirect lands here (served on the public downloads port at /oauth/callback). */
export async function oauthCallback(query) {
  const flow = pending.get(query.get("state") || "");
  if (!flow || Date.now() - flow.at > 15 * 60_000) throw new Error("This sign-in link expired. Ask ALLORA for a new one.");
  pending.delete(query.get("state"));
  const config = OAUTH[flow.platform];
  const app = oauthApp(flow.platform);
  const body = form({
    grant_type: "authorization_code",
    code: query.get("code"),
    redirect_uri: flow.redirect,
    ...(config.pkce ? { code_verifier: flow.verifier } : {}),
    ...(config.basicAuth ? { client_id: app.id } : { client_id: app.id, client_secret: app.secret }),
  });
  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    ...(config.basicAuth ? { Authorization: `Basic ${Buffer.from(`${app.id}:${app.secret}`).toString("base64")}` } : {}),
  };
  const tokens = await call(config.token, { method: "POST", headers, body });
  const account = {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
  };
  const user = userFromToken(flow.token);
  const connected = await describeAccount(flow.platform, account);
  updateSecrets(user, (secrets) => ({ ...secrets, social: { ...secrets.social, [flow.platform]: connected } }));
  return flow.platform;
}

async function freshToken(user, platform, account) {
  const config = OAUTH[platform];
  const app = oauthApp(platform);
  if (!account.refresh_token || !account.expires_at || account.expires_at - Date.now() > 120_000 || !config || !app)
    return account.access_token;
  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    ...(config.basicAuth ? { Authorization: `Basic ${Buffer.from(`${app.id}:${app.secret}`).toString("base64")}` } : {}),
  };
  const tokens = await call(config.token, {
    method: "POST",
    headers,
    body: form({
      grant_type: "refresh_token",
      refresh_token: account.refresh_token,
      ...(config.basicAuth ? { client_id: app.id } : { client_id: app.id, client_secret: app.secret }),
    }),
  });
  const next = {
    ...account,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token || account.refresh_token,
    expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined,
  };
  updateSecrets(user, (secrets) => ({ ...secrets, social: { ...secrets.social, [platform]: next } }));
  return next.access_token;
}

/** Fills in who the account is (and page / Instagram ids) so posts know where to go. */
async function describeAccount(platform, account) {
  const token = account.access_token;
  if (platform === "x") {
    const me = await call("https://api.x.com/2/users/me", { headers: bearer(token) });
    return { ...account, user_id: me.data.id, name: `@${me.data.username}` };
  }
  if (platform === "linkedin") {
    const me = await call("https://api.linkedin.com/v2/userinfo", { headers: bearer(token) });
    return { ...account, author: account.author || `urn:li:person:${me.sub}`, name: me.name };
  }
  if (platform === "youtube") {
    const me = await call("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: bearer(token) });
    return { ...account, channel_id: me.items?.[0]?.id, name: me.items?.[0]?.snippet?.title };
  }
  if (platform === "reddit") {
    const me = await call("https://oauth.reddit.com/api/v1/me", { headers: bearer(token) });
    return { ...account, name: `u/${me.name}` };
  }
  if (platform === "telegram") {
    const me = await call(`https://api.telegram.org/bot${token}/getMe`);
    return { ...account, name: `@${me.result.username}` };
  }
  if (platform === "facebook" || platform === "instagram") {
    const pages = await call(`${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${token}`);
    const page = pages.data?.find((p) => !account.page_id || p.id === account.page_id) ?? pages.data?.[0];
    if (!page) return account;
    return {
      ...account,
      page_id: page.id,
      page_token: page.access_token,
      ig_user_id: account.ig_user_id || page.instagram_business_account?.id,
      name: page.name,
    };
  }
  return account;
}

function accountFor(user, platform) {
  const account = readSecrets(user).social?.[platform];
  if (!account) throw new Error(`No ${platform} account connected. Use social_connect first.`);
  return account;
}

async function publish(user, platform, post) {
  const account = accountFor(user, platform);
  const token = await freshToken(user, platform, account);
  const text = [post.text, post.link && platform !== "facebook" && platform !== "reddit" ? post.link : ""].filter(Boolean).join("\n\n");
  switch (platform) {
    case "x": {
      const result = await call("https://api.x.com/2/tweets", {
        method: "POST",
        headers: { ...bearer(token), "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      return { id: result.data.id, url: `https://x.com/i/web/status/${result.data.id}` };
    }
    case "facebook": {
      const pageToken = account.page_token || token;
      const result = post.media_url
        ? await call(`${GRAPH}/${account.page_id}/photos`, { method: "POST", body: form({ url: post.media_url, caption: post.text, access_token: pageToken }) })
        : await call(`${GRAPH}/${account.page_id}/feed`, { method: "POST", body: form({ message: post.text, link: post.link, access_token: pageToken }) });
      const id = result.post_id || result.id;
      return { id, url: `https://facebook.com/${id}` };
    }
    case "instagram": {
      if (!post.media_url) throw new Error("Instagram posts need media_url (a public image or video URL).");
      if (!account.ig_user_id) throw new Error("No Instagram business account is linked to the connected Facebook page.");
      const video = /\.(mp4|mov)(\?|$)/i.test(post.media_url);
      const media = await call(`${GRAPH}/${account.ig_user_id}/media`, {
        method: "POST",
        body: form({
          ...(video ? { media_type: "REELS", video_url: post.media_url } : { image_url: post.media_url }),
          caption: text,
          access_token: token,
        }),
      });
      for (let i = 0; video && i < 30; i++) {
        const status = await call(`${GRAPH}/${media.id}?fields=status_code&access_token=${token}`);
        if (status.status_code === "FINISHED") break;
        if (status.status_code === "ERROR") throw new Error("Instagram could not process the video.");
        await new Promise((done) => setTimeout(done, 5000));
      }
      const result = await call(`${GRAPH}/${account.ig_user_id}/media_publish`, {
        method: "POST",
        body: form({ creation_id: media.id, access_token: token }),
      });
      return { id: result.id };
    }
    case "linkedin": {
      const response = await fetch("https://api.linkedin.com/rest/posts", {
        method: "POST",
        headers: {
          ...bearer(token),
          "Content-Type": "application/json",
          "LinkedIn-Version": "202405",
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: JSON.stringify({
          author: account.author,
          commentary: text,
          visibility: "PUBLIC",
          distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
          lifecycleState: "PUBLISHED",
          isReshareDisabledByAuthor: false,
        }),
      });
      if (!response.ok) throw new Error(`LinkedIn ${response.status}: ${(await response.text()).slice(0, 300)}`);
      const id = response.headers.get("x-restli-id");
      return { id, url: id ? `https://www.linkedin.com/feed/update/${id}` : undefined };
    }
    case "youtube": {
      if (!post.media_url) throw new Error("YouTube uploads need media_url (a public video URL).");
      const video = await fetch(post.media_url);
      if (!video.ok) throw new Error(`Could not download the video (${video.status}).`);
      const bytes = Buffer.from(await video.arrayBuffer());
      const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
        method: "POST",
        headers: { ...bearer(token), "Content-Type": "application/json", "X-Upload-Content-Length": String(bytes.length) },
        body: JSON.stringify({
          snippet: { title: (post.title || post.text || "Video").slice(0, 100), description: text },
          status: { privacyStatus: post.privacy || "public", ...(post.publish_at ? { privacyStatus: "private", publishAt: post.publish_at } : {}) },
        }),
      });
      if (!start.ok) throw new Error(`YouTube ${start.status}: ${(await start.text()).slice(0, 300)}`);
      const uploaded = await call(start.headers.get("location"), { method: "PUT", headers: { "Content-Type": "video/*" }, body: bytes });
      return { id: uploaded.id, url: `https://youtu.be/${uploaded.id}` };
    }
    case "telegram": {
      const chat = post.chat_id || account.chat_id;
      if (!chat) throw new Error("Telegram needs chat_id (a channel like @mychannel, with the bot as admin).");
      const result = post.media_url
        ? await call(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: form({ chat_id: chat, photo: post.media_url, caption: text }) })
        : await call(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", body: form({ chat_id: chat, text }) });
      return { id: `${chat}:${result.result.message_id}` };
    }
    case "reddit": {
      if (!post.subreddit || !post.title) throw new Error("Reddit posts need subreddit and title.");
      const result = await call("https://oauth.reddit.com/api/submit", {
        method: "POST",
        headers: bearer(token),
        body: form({
          api_type: "json",
          sr: post.subreddit,
          title: post.title,
          kind: post.link ? "link" : "self",
          ...(post.link ? { url: post.link } : { text: post.text }),
        }),
      });
      const data = result.json?.data;
      if (result.json?.errors?.length) throw new Error(`Reddit: ${JSON.stringify(result.json.errors)}`);
      return { id: data?.name, url: data?.url };
    }
  }
  throw new Error(`Unknown platform ${platform}`);
}

async function remove(user, platform, id) {
  const account = accountFor(user, platform);
  const token = await freshToken(user, platform, account);
  if (platform === "x") return call(`https://api.x.com/2/tweets/${id}`, { method: "DELETE", headers: bearer(token) });
  if (platform === "facebook") return call(`${GRAPH}/${id}?access_token=${account.page_token || token}`, { method: "DELETE" });
  if (platform === "linkedin")
    return fetch(`https://api.linkedin.com/rest/posts/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { ...bearer(token), "LinkedIn-Version": "202405", "X-Restli-Protocol-Version": "2.0.0" },
    }).then((r) => ({ deleted: r.ok }));
  if (platform === "youtube") return fetch(`https://www.googleapis.com/youtube/v3/videos?id=${id}`, { method: "DELETE", headers: bearer(token) }).then((r) => ({ deleted: r.ok }));
  if (platform === "telegram") {
    const [chat, message] = id.split(/:(?=[^:]+$)/);
    return call(`https://api.telegram.org/bot${token}/deleteMessage`, { method: "POST", body: form({ chat_id: chat, message_id: message }) });
  }
  if (platform === "reddit") return call("https://oauth.reddit.com/api/del", { method: "POST", headers: bearer(token), body: form({ id }) });
  throw new Error(`${platform} does not allow deleting posts through its API.`);
}

async function analytics(user, platform, id) {
  const account = accountFor(user, platform);
  const token = await freshToken(user, platform, account);
  switch (platform) {
    case "x":
      return id
        ? call(`https://api.x.com/2/tweets/${id}?tweet.fields=public_metrics,created_at`, { headers: bearer(token) })
        : call(`https://api.x.com/2/users/${account.user_id}?user.fields=public_metrics`, { headers: bearer(token) });
    case "facebook": {
      const pageToken = account.page_token || token;
      return id
        ? call(`${GRAPH}/${id}?fields=message,created_time,shares,reactions.summary(true).limit(0),comments.summary(true).limit(0),insights.metric(post_impressions,post_impressions_unique,post_clicks)&access_token=${pageToken}`)
        : call(`${GRAPH}/${account.page_id}?fields=name,followers_count,fan_count,posts.limit(10){id,message,created_time}&access_token=${pageToken}`);
    }
    case "instagram":
      return id
        ? call(`${GRAPH}/${id}/insights?metric=reach,likes,comments,shares,saved,total_interactions&access_token=${token}`)
        : call(`${GRAPH}/${account.ig_user_id}?fields=username,followers_count,media_count,media.limit(10){id,caption,permalink,like_count,comments_count,timestamp}&access_token=${token}`);
    case "linkedin":
      if (!id) return { account: account.name, note: "LinkedIn gives per-post counts only; pass post_id." };
      return call(`https://api.linkedin.com/rest/socialActions/${encodeURIComponent(id)}`, {
        headers: { ...bearer(token), "LinkedIn-Version": "202405", "X-Restli-Protocol-Version": "2.0.0" },
      });
    case "youtube":
      return id
        ? call(`https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${id}`, { headers: bearer(token) })
        : call("https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&mine=true", { headers: bearer(token) });
    case "telegram":
      return call(`https://api.telegram.org/bot${token}/getChatMemberCount?chat_id=${encodeURIComponent(account.chat_id || "")}`);
    case "reddit":
      return id
        ? call(`https://oauth.reddit.com/api/info?id=${id}`, { headers: bearer(token) })
        : call("https://oauth.reddit.com/api/v1/me", { headers: bearer(token) });
  }
  throw new Error(`Unknown platform ${platform}`);
}

/** Comments on one of the user's posts, newest first, so the agent can pick what to answer. */
async function comments(user, platform, id) {
  const account = accountFor(user, platform);
  const token = await freshToken(user, platform, account);
  switch (platform) {
    case "x": {
      const result = await call(
        `https://api.x.com/2/tweets/search/recent?query=${encodeURIComponent(`conversation_id:${id}`)}&tweet.fields=author_id,created_at,in_reply_to_user_id&max_results=50`,
        { headers: bearer(token) },
      );
      return result.data ?? [];
    }
    case "facebook":
      return (
        await call(
          `${GRAPH}/${id}/comments?fields=id,message,from,created_time&order=reverse_chronological&access_token=${account.page_token || token}`,
        )
      ).data;
    case "instagram":
      return (
        await call(
          `${GRAPH}/${id}/comments?fields=id,text,username,timestamp,replies{id,text,username}&access_token=${token}`,
        )
      ).data;
    case "youtube":
      return (
        await call(
          `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${id}&maxResults=50&order=time`,
          { headers: bearer(token) },
        )
      ).items?.map((item) => ({
        id: item.id,
        author: item.snippet.topLevelComment.snippet.authorDisplayName,
        text: item.snippet.topLevelComment.snippet.textOriginal,
        at: item.snippet.topLevelComment.snippet.publishedAt,
      }));
    case "reddit":
      return call(`https://oauth.reddit.com/comments/${String(id).replace(/^t3_/, "")}?limit=50`, {
        headers: bearer(token),
      });
  }
  throw new Error(
    `${platform} comments are not available through this server; use connected apps or the site in the computer's browser.`,
  );
}

/** Reply to a post or comment (reply_to is the post or comment id on that platform). */
async function reply(user, platform, replyTo, text) {
  const account = accountFor(user, platform);
  const token = await freshToken(user, platform, account);
  switch (platform) {
    case "x": {
      const result = await call("https://api.x.com/2/tweets", {
        method: "POST",
        headers: { ...bearer(token), "Content-Type": "application/json" },
        body: JSON.stringify({ text, reply: { in_reply_to_tweet_id: replyTo } }),
      });
      return { id: result.data.id, url: `https://x.com/i/web/status/${result.data.id}` };
    }
    case "facebook":
      return call(`${GRAPH}/${replyTo}/comments`, {
        method: "POST",
        body: form({ message: text, access_token: account.page_token || token }),
      });
    case "instagram":
      // A comment id gets a threaded reply; a media id gets a new top-level comment.
      try {
        return await call(`${GRAPH}/${replyTo}/replies`, {
          method: "POST",
          body: form({ message: text, access_token: token }),
        });
      } catch {
        return call(`${GRAPH}/${replyTo}/comments`, {
          method: "POST",
          body: form({ message: text, access_token: token }),
        });
      }
    case "youtube":
      return call("https://www.googleapis.com/youtube/v3/comments?part=snippet", {
        method: "POST",
        headers: { ...bearer(token), "Content-Type": "application/json" },
        body: JSON.stringify({ snippet: { parentId: replyTo, textOriginal: text } }),
      });
    case "reddit":
      return call("https://oauth.reddit.com/api/comment", {
        method: "POST",
        headers: bearer(token),
        body: form({ api_type: "json", thing_id: replyTo, text }),
      });
    case "telegram": {
      const [chat, message] = String(replyTo).split(/:(?=[^:]+$)/);
      return call(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        body: form({ chat_id: chat, text, reply_to_message_id: message }),
      });
    }
  }
  throw new Error(
    `${platform} replies are not available through this server; use connected apps or the site in the computer's browser.`,
  );
}

// Scheduled posts: one server-wide sealed list, checked every 30 seconds.
function schedule() {
  return readServerState("social-schedule", []);
}

export function startScheduler(log) {
  setInterval(async () => {
    const items = schedule();
    const due = items.filter((item) => item.status === "scheduled" && Date.parse(item.at) <= Date.now());
    if (!due.length) return;
    for (const item of due) {
      try {
        const result = await publish(userFromToken(item.token), item.platform, item.post);
        Object.assign(item, { status: "posted", result, postedAt: new Date().toISOString() });
      } catch (error) {
        Object.assign(item, { status: "failed", error: String(error.message) });
      }
    }
    const fresh = schedule().map((item) => due.find((d) => d.id === item.id) ?? item);
    writeServerState("social-schedule", fresh);
    log?.(`social: ran ${due.length} scheduled post(s)`);
  }, 30_000).unref();
}

const postProperties = {
  platform: { type: "string", enum: PLATFORMS },
  text: { type: "string" },
  media_url: { type: "string", description: "Public image or video URL (needed for Instagram and YouTube)." },
  link: { type: "string" },
  title: { type: "string", description: "Reddit post title or YouTube video title." },
  subreddit: { type: "string" },
  chat_id: { type: "string", description: "Telegram channel or chat." },
  privacy: { type: "string", enum: ["public", "unlisted", "private"] },
};

export function socialTools(publicBase) {
  return [
    {
      name: "social_connect",
      description:
        "Connect one of the user's own social accounts through the platform's official API: x, facebook (a Page), instagram (a Business/Creator account linked to a Page), linkedin, youtube, telegram (a bot token plus chat_id) or reddit. Without access_token it returns a sign-in link to send the user (when the server has that platform's OAuth app). With access_token (and refresh_token) the user created themselves, it saves them. Never creates accounts.",
      inputSchema: {
        type: "object",
        properties: {
          platform: { type: "string", enum: PLATFORMS },
          access_token: { type: "string" },
          refresh_token: { type: "string" },
          page_id: { type: "string" },
          ig_user_id: { type: "string" },
          chat_id: { type: "string" },
          author: { type: "string", description: "LinkedIn author URN, such as urn:li:organization:123." },
        },
        required: ["platform"],
      },
      async handler(user, args, context) {
        if (!args.access_token) {
          const redirect = `${await publicBase()}/oauth/callback`;
          const url = oauthStart(context.token, args.platform, redirect);
          if (!url)
            return {
              error:
                args.platform === "telegram"
                  ? "Telegram connects with a bot token from @BotFather and the channel's chat_id (the bot must be a channel admin). Ask the user for them, then call social_connect with access_token and chat_id."
                  : `No ${args.platform} sign-in app is set up on this server. Two ways to connect: the server operator sets DEVTOOLS_${appKey(args.platform)}_CLIENT_ID and DEVTOOLS_${appKey(args.platform)}_CLIENT_SECRET from the platform's developer app and registers ${redirect} as its redirect URI, or the user pastes an access token they created in the platform's developer settings.`,
            };
          return { sign_in_url: url, redirect_uri: redirect, note: "Send this link to the user; the account is saved when they finish." };
        }
        const { platform, ...fields } = args;
        const account = await describeAccount(platform, fields);
        updateSecrets(user, (secrets) => ({ ...secrets, social: { ...secrets.social, [platform]: account } }));
        return { connected: platform, name: account.name };
      },
    },
    {
      name: "social_accounts",
      description: "List the user's connected social accounts.",
      inputSchema: { type: "object", properties: {} },
      async handler(user) {
        const social = readSecrets(user).social ?? {};
        return Object.fromEntries(Object.entries(social).map(([platform, account]) => [platform, { name: account.name ?? "connected" }]));
      },
    },
    {
      name: "social_disconnect",
      description: "Forget a connected social account's tokens.",
      inputSchema: { type: "object", properties: { platform: { type: "string", enum: PLATFORMS } }, required: ["platform"] },
      async handler(user, { platform }) {
        updateSecrets(user, (secrets) => {
          const social = { ...secrets.social };
          delete social[platform];
          return { ...secrets, social };
        });
        return { disconnected: platform };
      },
    },
    {
      name: "social_post",
      description: "Publish a post now on a connected account. Confirm the exact text and account with the user first.",
      inputSchema: { type: "object", properties: postProperties, required: ["platform"] },
      handler: (user, { platform, ...post }) => publish(user, platform, post),
    },
    {
      name: "social_schedule",
      description: "Schedule a post for a future time (ISO 8601 with offset). Confirm text, account and time with the user first.",
      inputSchema: {
        type: "object",
        properties: { ...postProperties, at: { type: "string" } },
        required: ["platform", "at"],
      },
      async handler(user, { platform, at, ...post }, context) {
        if (Number.isNaN(Date.parse(at))) throw new Error("at must be an ISO 8601 time.");
        accountFor(user, platform);
        const item = { id: `sp_${randomBytes(6).toString("hex")}`, user: user.id, token: context.token, platform, at, post, status: "scheduled" };
        writeServerState("social-schedule", [...schedule(), item]);
        return { scheduled: item.id, platform, at };
      },
    },
    {
      name: "social_scheduled",
      description: "List the user's scheduled, posted and failed scheduled posts.",
      inputSchema: { type: "object", properties: {} },
      async handler(user) {
        return schedule()
          .filter((item) => item.user === user.id)
          .map(({ token: _token, user: _user, ...item }) => item);
      },
    },
    {
      name: "social_cancel",
      description: "Cancel a scheduled post that has not gone out yet.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      async handler(user, { id }) {
        const items = schedule();
        const item = items.find((entry) => entry.id === id && entry.user === user.id && entry.status === "scheduled");
        if (!item) return { error: "No scheduled post with that id." };
        item.status = "cancelled";
        writeServerState("social-schedule", items);
        return { cancelled: id };
      },
    },
    {
      name: "social_delete_post",
      description: "Delete a published post (x, facebook, linkedin, youtube, telegram, reddit). Confirm with the user first.",
      inputSchema: {
        type: "object",
        properties: { platform: { type: "string", enum: PLATFORMS }, post_id: { type: "string" } },
        required: ["platform", "post_id"],
      },
      handler: (user, { platform, post_id }) => remove(user, platform, post_id),
    },
    {
      name: "social_analytics",
      description: "Read analytics: one post's metrics (post_id) or the account's followers and recent posts.",
      inputSchema: {
        type: "object",
        properties: { platform: { type: "string", enum: PLATFORMS }, post_id: { type: "string" } },
        required: ["platform"],
      },
      handler: (user, { platform, post_id }) => analytics(user, platform, post_id),
    },
    {
      name: "social_comments",
      description: "Read the comments on one of the user's posts (x, facebook, instagram, youtube, reddit) so you can summarize or answer them.",
      inputSchema: {
        type: "object",
        properties: { platform: { type: "string", enum: PLATFORMS }, post_id: { type: "string" } },
        required: ["platform", "post_id"],
      },
      handler: (user, { platform, post_id }) => comments(user, platform, post_id),
    },
    {
      name: "social_reply",
      description:
        "Reply publicly to a post or comment on a connected account (x, facebook, instagram, youtube, reddit, telegram). Confirm the exact reply text with the user first unless they approved replying on their behalf.",
      inputSchema: {
        type: "object",
        properties: {
          platform: { type: "string", enum: PLATFORMS },
          reply_to: { type: "string", description: "The post or comment id to answer." },
          text: { type: "string" },
        },
        required: ["platform", "reply_to", "text"],
      },
      handler: (user, { platform, reply_to, text }) => reply(user, platform, reply_to, text),
    },
  ];
}
