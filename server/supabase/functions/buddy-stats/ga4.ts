// Website numbers from the Google Analytics 4 Data API, read with a service account
// that has Viewer access to the property. Only consenting visitors are in GA4.
type Env = (name: string) => string | undefined;

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const text = (value: string) => b64url(new TextEncoder().encode(value));

async function accessToken(
  account: { client_email: string; private_key: string },
  fetcher: typeof fetch,
) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${text(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${text(
    JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/analytics.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const pem = account.private_key
    .replace(/-----[^-]+-----/g, "")
    .replace(/\s+/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      key,
      new TextEncoder().encode(unsigned),
    ),
  );
  const response = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${b64url(signature)}`,
    }),
  });
  if (!response.ok) throw new Error(`ga4_token_${response.status}`);
  return (await response.json()).access_token as string;
}

type Row = {
  dimensionValues?: { value: string }[];
  metricValues?: { value: string }[];
};

/** Converts a GA4 "YYYYMMDDHHmm" wall time in the property's time zone to ISO UTC. */
export function zonedMinuteToIso(value: string, timeZone: string) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(value);
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const offset = (at: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .formatToParts(new Date(at))
        .map((p) => [p.type, p.value]),
    );
    return (
      Date.UTC(
        +parts.year,
        +parts.month - 1,
        +parts.day,
        +parts.hour,
        +parts.minute,
      ) - at
    );
  };
  const first = wall - offset(wall);
  return new Date(wall - offset(first)).toISOString();
}

export async function siteStats(env: Env, fetcher: typeof fetch) {
  const property = env("GA4_PROPERTY_ID");
  const credentials = env("GA4_SERVICE_ACCOUNT");
  if (!property || !credentials) return { configured: false };
  const token = await accessToken(JSON.parse(credentials), fetcher);
  const call = async (
    method: "runReport" | "runRealtimeReport",
    body: unknown,
  ) => {
    const response = await fetcher(
      `https://analyticsdata.googleapis.com/v1beta/properties/${property}:${method}`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok) throw new Error(`ga4_${method}_${response.status}`);
    return ((await response.json()).rows ?? []) as Row[];
  };
  const range = [{ startDate: "29daysAgo", endDate: "today" }];
  // Latest visit and latest download click, with the property's time zone.
  const lastResponse = await fetcher(
    `https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        dateRanges: range,
        dimensions: [{ name: "eventName" }, { name: "dateHourMinute" }],
        metrics: [{ name: "eventCount" }],
        dimensionFilter: {
          filter: {
            fieldName: "eventName",
            inListFilter: {
              values: ["page_view", "download", "click", "play_video"],
            },
          },
        },
        orderBys: [
          { dimension: { dimensionName: "dateHourMinute" }, desc: true },
        ],
        limit: 200,
      }),
    },
  );
  if (!lastResponse.ok) throw new Error(`ga4_latest_${lastResponse.status}`);
  const lastBody = await lastResponse.json();
  const timeZone: string = lastBody.metadata?.timeZone ?? "UTC";
  const latestOf = (name: string) => {
    const row = ((lastBody.rows ?? []) as Row[]).find(
      (r) => r.dimensionValues?.[0]?.value === name,
    );
    const minute = row?.dimensionValues?.[1]?.value;
    return minute ? zonedMinuteToIso(minute, timeZone) : null;
  };
  const top = (dimension: string, metric = "activeUsers", limit = 8) =>
    call("runReport", {
      dateRanges: range,
      dimensions: [{ name: dimension }],
      metrics: [{ name: metric }],
      orderBys: [{ metric: { metricName: metric }, desc: true }],
      limit,
    }).then((rows) =>
      rows.map((r) => ({
        name: r.dimensionValues?.[0]?.value ?? "",
        value: Number(r.metricValues?.[0]?.value ?? 0),
      })),
    );
  const [
    daily,
    totals,
    events,
    sources,
    countries,
    devices,
    systems,
    realtime,
    links,
    sourceMedium,
    referrers,
    campaigns,
  ] = await Promise.all([
    call("runReport", {
      dateRanges: range,
      dimensions: [{ name: "date" }],
      metrics: [
        { name: "activeUsers" },
        { name: "sessions" },
        { name: "screenPageViews" },
      ],
      orderBys: [{ dimension: { dimensionName: "date" } }],
    }),
    call("runReport", {
      dateRanges: range,
      metrics: [
        { name: "activeUsers" },
        { name: "newUsers" },
        { name: "sessions" },
        { name: "screenPageViews" },
        { name: "averageSessionDuration" },
        { name: "engagementRate" },
      ],
    }),
    top("eventName", "eventCount", 20),
    top("sessionSource"),
    top("country"),
    top("deviceCategory"),
    top("operatingSystem"),
    call("runRealtimeReport", { metrics: [{ name: "activeUsers" }] }),
    call("runReport", {
      dateRanges: range,
      dimensions: [{ name: "linkUrl" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: {
        filter: { fieldName: "eventName", stringFilter: { value: "click" } },
      },
      orderBys: [{ metric: { metricName: "eventCount" }, desc: true }],
      limit: 10,
    }),
    top("sessionSourceMedium", "sessions", 10),
    // Full referring page of each page view; "(not set)" for direct visits.
    top("pageReferrer", "screenPageViews", 10),
    top("sessionCampaignName", "sessions", 10),
  ]);
  const t = totals[0]?.metricValues?.map((m) => Number(m.value)) ?? [];
  return {
    configured: true,
    totals: {
      visitors: t[0] ?? 0,
      new_visitors: t[1] ?? 0,
      sessions: t[2] ?? 0,
      page_views: t[3] ?? 0,
      avg_session_seconds: t[4] ?? 0,
      engagement_rate: t[5] ?? 0,
    },
    latest: {
      visit: latestOf("page_view"),
      download_click: latestOf("download"),
      outbound_click: latestOf("click"),
      video_play: latestOf("play_video"),
      time_zone: timeZone,
    },
    realtime_visitors: Number(realtime[0]?.metricValues?.[0]?.value ?? 0),
    daily: daily.map((r) => {
      const d = r.dimensionValues?.[0]?.value ?? "";
      const [users, sessions, views] = (r.metricValues ?? []).map((m) =>
        Number(m.value),
      );
      return {
        day: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`,
        visitors: users,
        sessions,
        views,
      };
    }),
    events: events.filter((e) =>
      [
        "download",
        "play_video",
        "watch_on_youtube",
        "open_github",
        "open_privacy",
        "companion_reply",
        "page_view",
        "first_visit",
        "scroll",
        "click",
      ].includes(e.name),
    ),
    links: links.map((r) => ({
      name: r.dimensionValues?.[0]?.value ?? "",
      value: Number(r.metricValues?.[0]?.value ?? 0),
    })),
    sources,
    source_medium: sourceMedium,
    referrers: referrers.filter((r) => r.name && r.name !== "(not set)"),
    campaigns: campaigns.filter(
      (c) => c.name && !/^\((not set|direct|referral|organic)\)$/.test(c.name),
    ),
    countries,
    devices,
    systems,
  };
}
