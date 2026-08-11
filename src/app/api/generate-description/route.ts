import { NextResponse } from "next/server";
import { generateText } from "@/llm/client";

interface GenerateDescriptionBody {
  brandName?: string;
  socialLinks?: Array<{ platform: string; url: string }>;
  niches?: string[];
  currentDescription?: string;
  recentDescriptions?: string[];
  language?: string;
}

function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(value: string): Set<string> {
  const normalized = normalizeForCompare(value);
  return new Set(normalized.split(" ").filter((token) => token.length > 2));
}

function jaccardSimilarity(a: string, b: string): number {
  const aSet = tokenSet(a);
  const bSet = tokenSet(b);
  if (aSet.size === 0 || bSet.size === 0) return 0;

  let intersection = 0;
  for (const token of aSet) {
    if (bSet.has(token)) intersection += 1;
  }

  const union = aSet.size + bSet.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function cleanDescription(value: string): string {
  return value
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseVariants(raw: string): string[] {
  const match = raw.match(/\[[\s\S]*\]/);
  if (!match) return [];

  try {
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => typeof item === "string")
      .map((item) => cleanDescription(item))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as GenerateDescriptionBody;
  const {
    brandName,
    socialLinks,
    niches,
    currentDescription,
    recentDescriptions,
    language = "fr",
  } = body;

  if (!brandName) {
    return NextResponse.json(
      { error: "Brand name is required" },
      { status: 400 }
    );
  }

  try {
    const linksText =
      socialLinks
        ?.map(
          (link: { platform: string; url: string }) =>
            `${link.platform}: ${link.url}`
        )
        .join("\n") || "Aucun lien fourni";

    const nichesText = niches?.join(", ") || "Général";
    const previousDescriptions = [
      ...(currentDescription ? [currentDescription] : []),
      ...(recentDescriptions || []),
    ]
      .map((value) => cleanDescription(value || ""))
      .filter(Boolean)
      .slice(0, 5);

    const variationAngles = [
      "vision et impact",
      "autorité et expertise",
      "communauté et proximité",
      "innovation et opportunités business",
      "résultats concrets et exécution",
    ];
    const selectedAngle =
      variationAngles[Math.floor(Math.random() * variationAngles.length)];
    const requestNonce = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;

    const systemPrompt = language === "en"
      ? `You are an expert copywriter specialized in digital branding. You create impactful brand descriptions for social media.

Your characteristics:
- You master the art of hooks in under 2 seconds
- You use proven copywriting techniques (AIDA, PAS, storytelling)
- You adapt tone to the target audience and niches
- You absolutely avoid generic and corporate phrasing
- You create descriptions that make people want to click and follow

You follow a strict process:
1. ANALYZE: Identify the brand's unique positioning
2. DIVERSIFY: Choose 3 radically different angles
3. WRITE: Draft each variant with a distinct style
4. VERIFY: Ensure no variant resembles another`
      : `Tu es un expert copywriter spécialisé dans le branding digital. Tu crées des descriptions de marque percutantes pour les réseaux sociaux.

Tes caractéristiques :
- Tu maîtrises l'art de la accroche en moins de 2 secondes
- Tu utilises des techniques de copywriting éprouvées (AIDA, PAS, storytelling)
- Tu adaptes le ton à la cible et aux niches
- Tu évites absolument les tournures génériques et corporate
- Tu crées des descriptions qui donnent envie de cliquer et de suivre

Tu travailles selon un processus strict :
1. ANALYSE : Tu identifies le positionnement unique de la marque
2. DIVERSIFICATION : Tu choisis 3 angles radicalement différents
3. RÉDACTION : Tu rédiges chaque variante avec un style distinct
4. VÉRIFICATION : Tu t'assures qu'aucune variante ne se ressemble`;

    const fewShotExamples = language === "en"
      ? `EXAMPLES OF GOOD RESULTS :

Brand: "TechFlow" | Niches: SaaS, Productivity | Links: linkedin.com/techflow

Variant 1 (number angle): "3 hours saved daily. TechFlow transforms your workflow with AI that truly understands your processes. The future of productivity is now."

Variant 2 (question angle): "Wasting time on repetitive tasks? TechFlow automates the boredom so you can focus on what matters. Discover how."

Variant 3 (community angle): "Join 5000+ professionals who revolutionized how they work. TechFlow adapts to you, not the other way around."

---

Brand: "GreenBite" | Niches: Food, Health | Links: instagram.com/greenbite

Variant 1 (promise angle): "Eating healthy has never been this good. GreenBite prepares organic meals that delight your taste buds and respect your body. Order in 2 clicks."

Variant 2 (social proof angle): "97% of our clients say they eat better since GreenBite. Chef-quality meals, delivered to your door, no compromise on quality."

Variant 3 (curiosity angle): "What if your next meal could be delicious, nutritious, and eco-friendly? GreenBite proves it's possible."`
      : `EXEMPLES DE BONS RÉSULTATS :

Marque: "TechFlow" | Niches: SaaS, Productivité | Liens: linkedin.com/techflow

Variante 1 (angle chiffre): "3h sauvevées par jour. TechFlow transforme votre workflow avec une IA qui comprend vraiment vos process. Le futur de la productivité, c'est maintenant."

Variante 2 (angle question): "Vous perdez du temps sur des tâches répétitives ? TechFlow automatise l'ennui pour que vous vous concentriez sur l'essentiel. Découvrez comment."

Variante 3 (angle communauté): "Rejoignez les 5000+ professionnels qui ont révolutionné leur façon de travailler. TechFlow, c'est l'outil qui s'adapte à vous, pas l'inverse."

---

Marque: "GreenBite" | Niches: Food, Santé | Liens: instagram.com/greenbite

Variante 1 (angle promesse): "Manger sain n'a jamais été aussi bon. GreenBite prépare des repas bio qui ravissent les papilles et respectent votre corps. Commandez en 2 clics."

Variante 2 (angle preuve sociale): "97% de nos clients disent qu'ils mangent mieux depuis GreenBite. Des plats chef, livrés chez vous, sans compromis sur la qualité."

Variante 3 (angle curiosité): "Et si votre prochain repas pouvait être à la fois délicieux, nutritif et éco-responsable ? GreenBite prouve que c'est possible."`;

    const previousDescriptionsBlock = previousDescriptions.length > 0
      ? language === "en"
        ? `\nExisting descriptions (DO NOT reformulate, be radically different):\n${previousDescriptions.map((text, i) => `${i + 1}. "${text}"`).join("\n")}`
        : `\nDescriptions existantes (NE PAS reformuler, sois radicalement différent) :\n${previousDescriptions.map((text, i) => `${i + 1}. "${text}"`).join("\n")}`
      : language === "en"
        ? "\nNo existing descriptions."
        : "\nAucune description existante.";

    const prompt = language === "en"
      ? `BRAND CONTEXT:
- Name: ${brandName}
- Niches: ${nichesText}
- Social links: ${linksText}
- Creative angle: ${selectedAngle}
- Nonce: ${requestNonce}
${previousDescriptionsBlock}

CREATION PROCESS (Chain of Thought):

STEP 1 - ANALYSIS:
Identify this brand's unique positioning. What makes it special? What is the main benefit for the audience?

STEP 2 - DIVERSIFICATION:
Choose 3 radically different angles:
- Variant 1: use a hook technique (number, surprising fact, statistic)
- Variant 2: use a rhetorical question or challenge
- Variant 3: use an emotional promise or benefit

STEP 3 - WRITING:
For each variant, apply these rules:
- 2 to 4 sentences maximum
- Unique vocabulary per variant (no repeated words between variants)
- Different syntactic structure (short/direct vs long/fluid)
- Tone: professional but never corporate
- Forbidden: "We are", "Our mission", "Our team", "Founded in"

STEP 4 - VERIFICATION:
Check that the 3 variants are VERY different from each other.

IMPORTANT: Generate the description in ${language === "en" ? "English" : "French"}.

${fewShotExamples}

Return ONLY a JSON array of 3 strings, no markdown, no backticks.`
      : `CONTEXTE MARQUE :
- Nom : ${brandName}
- Niches : ${nichesText}
- Liens sociaux : ${linksText}
- Angle créatif : ${selectedAngle}
- Nonce : ${requestNonce}
${previousDescriptionsBlock}

PROCESSUS DE CRÉATION (Chain of Thought) :

ÉTAPE 1 - ANALYSE :
Identifie le positionnement unique de cette marque. Qu'est-ce qui la distingue ? Quel est le bénéfice principal pour l'audience ?

ÉTAPE 2 - DIVERSIFICATION :
Choisis 3 angles radicalement différents :
- Variante 1 : utilise une technique de accroche (chiffre, fait surprenant, statistic)
- Variante 2 : utilise une question rhétorique ou un challenge
- Variante 3 : utilise une promesse ou un bénéfice émotionnel

ÉTAPE 3 - RÉDACTION :
Pour chaque variante, applique ces règles :
- 2 à 4 phrases maximum
- Vocabulaire unique à chaque variante (pas de mots répétés entre variantes)
- Structure syntaxique différente (phrase courte/droite vs longue/fluide)
- Ton : professionnel mais jamais corporate
- Interdit : "Nous sommes", "Notre mission", "Notre équipe", "Fondée en"

ÉTAPE 4 - VÉRIFICATION :
Vérifie que les 3 variantes sont TRÈS différentes les unes des autres.

IMPORTANT : Génère la description en français.

${fewShotExamples}

Retourne UNIQUEMENT un JSON array de 3 strings, sans markdown, sans backticks.`;

    const result = await generateText({
      prompt,
      systemPrompt,
      taskType: "content",
      temperature: 1.1,
    });

    const variants = parseVariants(result.text);

    if (variants.length === 0) {
      const fallback = cleanDescription(result.text);
      return NextResponse.json({ description: fallback });
    }

    const pool = [...new Set(variants)];
    const baseline = previousDescriptions.map((value) =>
      normalizeForCompare(value)
    );

    let selected = pool[0];
    let bestScore = Number.POSITIVE_INFINITY;

    for (const candidate of pool) {
      const normalizedCandidate = normalizeForCompare(candidate);
      const score =
        baseline.length === 0
          ? 0
          : Math.max(
              ...baseline.map((item) =>
                jaccardSimilarity(normalizedCandidate, item)
              )
            );

      if (score < bestScore) {
        bestScore = score;
        selected = candidate;
      }
    }

    return NextResponse.json({
      description: selected,
      variants: pool,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[Generate Description] FAILED:", msg);
    return NextResponse.json(
      { error: "Generation failed: " + msg.slice(0, 200) },
      { status: 500 }
    );
  }
}
