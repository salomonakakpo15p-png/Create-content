import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { normalizePlatform } from "@/lib/publishing/providers";

interface TestChannelBody {
  type?: string;
  accessToken?: string;
  channelId?: string;
}

async function testTelegram(token: string, channelId?: string) {
  const meResponse = await fetch(`https://api.telegram.org/bot${token}/getMe`);
  const mePayload = (await meResponse.json().catch(() => ({}))) as {
    ok?: boolean;
    description?: string;
    result?: { username?: string };
  };

  if (!meResponse.ok || !mePayload.ok) {
    return {
      ok: false,
      error: mePayload.description || `Telegram HTTP ${meResponse.status}`,
    };
  }

  if (channelId) {
    const chatResponse = await fetch(
      `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(channelId)}`
    );
    const chatPayload = (await chatResponse.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { title?: string; id?: number | string };
    };

    if (!chatResponse.ok || !chatPayload.ok) {
      return {
        ok: false,
        error: chatPayload.description || `Telegram getChat HTTP ${chatResponse.status}`,
      };
    }

    return {
      ok: true,
      message: `Bot @${mePayload.result?.username || "unknown"} connected to chat.`,
      details: chatPayload.result || {},
    };
  }

  return {
    ok: true,
    message: `Bot @${mePayload.result?.username || "unknown"} is reachable.`,
    details: mePayload.result || {},
  };
}

async function testFacebook(token: string, pageId?: string) {
  if (!pageId) {
    return { ok: false, error: "Page ID is required for Facebook." };
  }

  const response = await fetch(
    `https://graph.facebook.com/v23.0/${encodeURIComponent(pageId)}?fields=id,name&access_token=${encodeURIComponent(token)}`
  );
  const payload = (await response.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.id) {
    return {
      ok: false,
      error: payload.error?.message || `Facebook HTTP ${response.status}`,
    };
  }

  return {
    ok: true,
    message: `Connected to Facebook page ${payload.name || payload.id}.`,
    details: payload,
  };
}

async function testInstagram(token: string, instagramUserId?: string) {
  if (!instagramUserId) {
    return { ok: false, error: "Instagram user ID is required." };
  }

  const response = await fetch(
    `https://graph.facebook.com/v23.0/${encodeURIComponent(instagramUserId)}?fields=id,username&access_token=${encodeURIComponent(token)}`
  );
  const payload = (await response.json().catch(() => ({}))) as {
    id?: string;
    username?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.id) {
    return {
      ok: false,
      error: payload.error?.message || `Instagram HTTP ${response.status}`,
    };
  }

  return {
    ok: true,
    message: `Connected to Instagram account @${payload.username || payload.id}.`,
    details: payload,
  };
}

async function testLinkedIn(token: string) {
  const response = await fetch("https://api.linkedin.com/v2/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    id?: string;
    localizedFirstName?: string;
    localizedLastName?: string;
    message?: string;
  };

  if (!response.ok || !payload.id) {
    return {
      ok: false,
      error: payload.message || `LinkedIn HTTP ${response.status}`,
    };
  }

  const fullName = [payload.localizedFirstName, payload.localizedLastName]
    .filter(Boolean)
    .join(" ")
    .trim();

  return {
    ok: true,
    message: `Connected to LinkedIn profile ${fullName || payload.id}.`,
    details: payload,
  };
}

async function testX(token: string) {
  const response = await fetch("https://api.x.com/2/users/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: { id?: string; username?: string; name?: string };
    title?: string;
    detail?: string;
  };

  if (!response.ok || !payload.data?.id) {
    return {
      ok: false,
      error: payload.detail || payload.title || `X HTTP ${response.status}`,
    };
  }

  return {
    ok: true,
    message: `Connected to X account @${payload.data.username || payload.data.id}.`,
    details: payload.data,
  };
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as TestChannelBody;
  const platform = normalizePlatform(body.type || "");
  const accessToken = body.accessToken?.trim() || "";
  const channelId = body.channelId?.trim() || "";

  if (!accessToken) {
    return NextResponse.json({ error: "Access token is required." }, { status: 400 });
  }

  try {
    let result: { ok: boolean; message?: string; error?: string; details?: unknown };

    if (platform === "telegram") {
      result = await testTelegram(accessToken, channelId || undefined);
    } else if (platform === "facebook") {
      result = await testFacebook(accessToken, channelId || undefined);
    } else if (platform === "instagram") {
      result = await testInstagram(accessToken, channelId || undefined);
    } else if (platform === "linkedin") {
      result = await testLinkedIn(accessToken);
    } else if (platform === "x") {
      result = await testX(accessToken);
    } else {
      return NextResponse.json(
        { error: `Unsupported platform: ${body.type || "unknown"}` },
        { status: 400 }
      );
    }

    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: result.message || "Connection successful.",
      details: result.details || {},
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Connection test failed." },
      { status: 500 }
    );
  }
}
