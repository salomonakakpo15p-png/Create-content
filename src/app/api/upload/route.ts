import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { createClient as createAdminClient } from "@supabase/supabase-js";

const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
];

function getUploadErrorMessage(error: unknown, hasServiceRole: boolean): string {
  const message = error instanceof Error ? error.message : "Unknown upload error";

  if (message.includes("Bucket not found")) {
    return "Le bucket de stockage 'brands' est introuvable.";
  }

  if (message.toLowerCase().includes("row-level security")) {
    return hasServiceRole
      ? "La policy storage bloque encore l'upload dans le bucket 'brands'. Verifie les policies storage.objects."
      : "La policy storage bloque l'upload dans le bucket 'brands'. Configure SUPABASE_SERVICE_ROLE_KEY pour bypass serveur.";
  }

  if (message.toLowerCase().includes("exceeded the maximum allowed")) {
    return "Le fichier est trop volumineux pour le bucket 'brands' (max 2MB).";
  }

  return message;
}

function getFileExtension(file: File): string {
  const fromName = file.name
    .split(".")
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  if (fromName) {
    return fromName;
  }

  const mimeToExt: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "image/svg+xml": "svg",
  };

  return mimeToExt[file.type] || "bin";
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const userScopedClient = createClient(cookieStore);
  const hasServiceRole =
    Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);

  const {
    data: { user },
  } = await userScopedClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const storageClient = hasServiceRole
    ? createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )
    : userScopedClient;

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Validate file type
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ error: "Invalid file type" }, { status: 400 });
    }

    // Keep API validation aligned with bucket file_size_limit
    if (file.size > MAX_LOGO_SIZE_BYTES) {
      return NextResponse.json({ error: "File too large (max 2MB)" }, { status: 400 });
    }

    const fileExt = getFileExtension(file);
    const fileName = `${user.id}/${Date.now()}-${crypto.randomUUID()}.${fileExt}`;

    const { error } = await storageClient.storage
      .from("brands")
      .upload(fileName, file, {
        cacheControl: "3600",
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (error) throw error;

    const { data: urlData } = storageClient.storage
      .from("brands")
      .getPublicUrl(fileName);

    return NextResponse.json({ url: urlData.publicUrl });
  } catch (error) {
    const message = getUploadErrorMessage(error, hasServiceRole);
    console.error("[upload-logo] Upload error", {
      userId: user.id,
      hasServiceRole,
      message,
      error,
    });
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
