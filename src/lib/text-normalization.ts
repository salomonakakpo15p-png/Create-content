const MOJIBAKE_PATTERN = /(\u00C3.|\u00C2.|\u00E2[\u0080-\u00BF]|\u00F0[\u0080-\u00BF]{2}|\uFFFD)/;

function decodeUnicodeEscapes(value: string): string {
  return value.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );
}

function mojibakeScore(value: string): number {
  return (value.match(/\u00C3.|\u00C2.|\u00E2[\u0080-\u00BF]|\u00F0[\u0080-\u00BF]{2}|\uFFFD/g) || []).length;
}

function repairMojibakeOnce(value: string): string {
  const bytes = new Uint8Array(Array.from(value, (char) => char.charCodeAt(0) & 0xff));
  return new TextDecoder("utf-8").decode(bytes);
}

export function normalizeText(value: string): string {
  if (!value) return "";

  let normalized = decodeUnicodeEscapes(value).normalize("NFC").trim();

  for (let i = 0; i < 2; i += 1) {
    if (!MOJIBAKE_PATTERN.test(normalized)) {
      break;
    }

    const repaired = repairMojibakeOnce(normalized).normalize("NFC").trim();

    if (repaired === normalized) {
      break;
    }

    if (mojibakeScore(repaired) <= mojibakeScore(normalized)) {
      normalized = repaired;
      continue;
    }

    break;
  }

  return normalized;
}

export function normalizeStringList(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const normalized = normalizeText(value);
    if (!normalized) continue;

    const key = normalized.toLocaleLowerCase("fr-FR");
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(normalized);
  }

  return result;
}
