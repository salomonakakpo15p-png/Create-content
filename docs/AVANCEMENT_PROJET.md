# Avancement du projet (snapshot du 13/07/2026)

## Boucle 9 (13/07/2026) : longueur par plateforme + threads X

- Nouveau module `src/lib/publishing/platform-limits.ts` : limites dures par
  plateforme (X 280/tweet, Instagram 2200, LinkedIn 3000, Telegram 4096,
  Facebook 63k), prereglages short/medium/long bornes par plateforme,
  `splitThread()` (decoupe aux phrases, numerotation n/N, jamais > 280).
- Formulaire de generation : selecteur "Longueur des posts" (court/moyen/long),
  stocke dans `metadata.planning.postLength`, applique par l'agent de contenu
  et le reformatage par plateforme (generation immediate ET jour J).
- X : en moyen/long le contenu est reformate en THREAD (segments separes par
  `---`), et `publishToX` publie les tweets chaines en reponses
  (`reply.in_reply_to_tweet_id`), y compris pour un texte long sans separateurs.
- 9 tests supplementaires (46 au total).

## Boucle 6 (13/07/2026) : nouveau flux de validation jour J + separation des canaux

- NOUVEAU FLUX : la planification cree des posts en statut `scheduled` (idee seule).
  Le jour J, le cron redige le texte final, passe le post en `pending_approval` et
  envoie le TEXTE COMPLET pour validation par Telegram ET email (Resend, optionnel).
  Seuls les posts `approved` (valides) sont publies au passage suivant du cron.
- Separation canaux : `config.purpose` = publishing | validation | both.
  `findChannelForPlatform` (publication) exclut les canaux validation ;
  `findValidationChannel` choisit le canal Telegram de validation.
  UI channel-connector : selecteur d'usage + badge sur les canaux connectes.
- Email de validation via Resend (`src/lib/notifications/email.ts`) — best effort,
  necessite RESEND_API_KEY (+ RESEND_FROM_EMAIL verifie).
- Vercel : `vercel.json` avec cron */10 min sur /api/schedule/process-due ;
  la route accepte GET + `Authorization: Bearer` (definir CRON_SECRET =
  SCHEDULE_CRON_SECRET sur Vercel) en plus de POST + `x-cron-secret`.
- Base videe le 13/07 : 222 scheduled_posts + 1 post supprimes (marque et canal
  Telegram conserves) pour reprise propre en production.
- 34 tests. Checklist prod : env Vercel (Supabase, cles IA, SCHEDULE_CRON_SECRET,
  CRON_SECRET, NEXT_PUBLIC_APP_URL, RESEND_API_KEY) + migration
  `20260712_sync_channels_columns.sql` dans le SQL Editor.

## Boucle 5 (13/07/2026) : validation par post + simulation e2e reussie

- Validation Telegram PAR POST (mode per_post) : un message par post avec
  plateforme, heure prevue, contenu complet et liens Valider/Refuser individuels
  (jeton pid). Plafond 30 messages, espacement 1,1 s (limite Telegram).
- Page generate : apercus lisibles (contenu complet depliable "Voir tout le post"),
  champs date/heure/nombre sur le composant Input, labels relies, aria-labels.
- SIMULATION DE BOUT EN BOUT REUSSIE : post approuve insere -> process-due ->
  generation IA at_publish -> reformatage plateforme -> PUBLIE sur Telegram
  (message_id 19) -> archive dans posts. Echec attendu et bien gere sur un
  vieux post LinkedIn (aucun canal LinkedIn configure).
- Limitation dev : les liens Valider/Refuser embarquent le port localhost du
  moment ; ils cassent quand le dev server change de port. En prod, definir
  NEXT_PUBLIC_APP_URL.
- Canal Telegram operationnel en base (bot @takacontentbot, chat 1584303873).

## Boucle 3 (12/07/2026) : validation par Telegram

- Nouveau module `src/lib/notifications/approval-token.ts`: jetons signes HMAC-SHA256
  (action approve/reject, user, brand, planId, expiration 7 jours) pour valider des
  posts depuis un lien externe sans session.
- Nouveau module `src/lib/notifications/telegram.ts`: envoi du message de validation
  via le canal Telegram de la marque (apercu du 1er post, boutons "Tout valider" /
  "Tout refuser" / "Ouvrir dans l'app").
- Nouvelle route `GET /api/approval?token=...`: verifie le jeton, passe les posts
  `pending_approval` du plan en `approved` ou `cancelled`, page HTML de confirmation FR.
- Branche dans `/api/schedule/generate`: apres insertion des posts en attente,
  notification Telegram best-effort (echec logge, non bloquant).
- 5 tests supplementaires (26 au total) sur la signature/verification des jetons.
- Verifie en reel: Supabase restaure, `process-due` repond 200, `/api/approval`
  teste avec jeton valide (plan inexistant), jeton falsifie et jeton manquant.
- Prerequis utilisateur: connecter un canal Telegram (bot token + chat_id) a la
  marque pour recevoir les notifications. Tables `notifications`, `sources`,
  `api_providers`, `profiles` absentes de l'instance Supabase (a creer via
  `supabase-schema.sql` si besoin des features associees).

## Boucle 2 (12/07/2026) : verification e2e + premiers tests

- Infrastructure de tests: vitest (`npm test`), config `vitest.config.ts` avec alias `@/`.
- 21 tests unitaires sur les modules purs critiques:
  - `src/lib/__tests__/config.test.ts` (placeholders, alias imole, routage)
  - `src/lib/__tests__/text-normalization.test.ts` (mojibake, unicode, dedup)
  - `src/lib/publishing/__tests__/providers.test.ts` (normalisation plateforme, tokens, canaux)
- Verifie en conditions reelles: l'app demarre, la page login s'affiche,
  `/api/schedule/process-due` refuse bien sans secret (401) et accepte le secret cron.
- Incident resolu: panic Turbopack "Next.js package not found" apres install vitest
  -> supprimer `.next` et relancer le dev server.
- BLOCAGE: le projet Supabase `mvlkjalkdvnyefmxcese.supabase.co` ne resout plus en DNS
  (projet probablement en pause cote Supabase). Aucun flux e2e (auth, marques,
  generation, publication) n'est testable tant qu'il n'est pas reactive dans le
  dashboard Supabase (ou remplace par un nouveau projet + maj `.env.local`).

## Boucle 1 (12/07/2026) : audit, nettoyage, configuration

- Configuration centralisee dans `src/lib/config.ts` (Supabase, providers IA, routage LLM, secret cron). Les valeurs vides ou placeholders ("REMPLACER...") sont ignorees.
- Bug corrige: les cles placeholder de `.env.local` enregistraient des providers IA casses dans la chaine de fallback.
- `.env.example` documente a la racine (toutes les variables, groupees par domaine).
- Code mort supprime: `src/lib/cauris.ts`, `src/lib/ai/providers.ts`, `src/lib/ai/prompts.ts`.
- `src/llm/registry.ts` et `/api/schedule/process-due` consomment la config centralisee.

Ce document donne un etat factuel de ce qui est livre, ce qui est stable, et ce qui reste a faire.

## Resume executif

- Build applicatif: `npm run build` passe.
- Base fonctionnelle livree: auth, dashboard, gestion marque, planification, approbation, publication programmee.
- Correctifs majeurs recents: upload logo, policies Supabase Storage, table `scheduled_posts`, variation de tons, distribution multi-plateformes.
- Reste a finaliser: provider AMD (stub), couverture tests, quelques points UX/encodage.

## Fonctionnalites livrees

### 1) Authentification et shell dashboard

- Connexion/inscription et callback auth.
- Shell dashboard commun sur les pages de travail.
- Garde d'acces par middleware sur les routes protegees.

Fichiers clefs:
- `src/app/(auth)/*`
- `src/app/(dashboard)/layout.tsx`
- `src/middleware.ts`

### 2) Gestion des marques (Brand)

- Creation, edition, suppression de marque.
- Champs supports: `name`, `type`, `description`, `audience`, `niches[]`, `platforms[]`, `tones[]`, `social_links[]`, `logo_url`.
- Compatibilite schema: fallback si certaines colonnes n'existent pas encore (message de migration explicite).

Fichiers clefs:
- `src/components/brand-form.tsx`
- `src/app/actions/brand.ts`

### 3) Upload logo et storage Supabase

- Upload via `/api/upload`.
- Taille max alignee au bucket: 2MB.
- Gestion explicite des erreurs bucket/policy/RLS.
- Fallback server-side via `SUPABASE_SERVICE_ROLE_KEY` quand dispo.

Fichiers/migrations clefs:
- `src/app/api/upload/route.ts`
- `supabase-migrations/20260626_fix_brand_logo_storage_policies.sql`
- `supabase-schema.sql`

### 4) Sources et recherche avant generation

- Le moteur de recherche recupere les URLs configurees.
- Scraping HTML (title/meta/extrait principal), parsing RSS/Atom.
- Fetch parallelise avec timeout.

Fichier clef:
- `src/lib/agents/research.ts`

### 5) Generation et planning IA

- Page generate revue (layout corrige, preview planning en bas).
- Modes simple/avance.
- Frequence, jours personnalises, time slots, validation par post/semaine/mois.
- Message "Mode test" conditionnel selon mode.

Fichier clef:
- `src/app/(dashboard)/brand/[id]/generate/generate-client.tsx`

### 6) Multi-tons + distribution multi-plateformes

- Marque avec plusieurs tons.
- Un slot de planning peut produire plusieurs posts, 1 par plateforme.
- Variation de ton appliquee sur le plan editorial.
- Meme message reformate selon la plateforme cible.

Fichiers clefs:
- `src/app/api/schedule/generate/route.ts`
- `src/lib/publishing/format.ts`

### 7) Planification + publication automatique

- Table `scheduled_posts` utilisee pour le pipeline de planification.
- Traitement des posts dus via `/api/schedule/process-due`.
- Support mode cron securise avec `x-cron-secret`.
- Generation au moment de publier (`at_publish`) + cache cross-post par groupe.
- Notifications et insertion dans `posts` apres publication.

Fichiers/migrations clefs:
- `src/app/api/schedule/process-due/route.ts`
- `src/app/(dashboard)/schedule/page.tsx`
- `supabase-migrations/20260626_create_scheduled_posts_table.sql`

## Correctifs recents fermes

- Echec upload logo lie aux policies Storage.
  - Corrige via migration de normalisation des policies et durcissement route upload.
- Echec enregistrement/update de brand selon etat schema.
  - Corrige via fallback dynamique et message explicite de migration.
- Absence de `public.scheduled_posts` sur certains environnements.
  - Corrige via migration idempotente de creation/synchronisation.
- Planning generate qui debordait.
  - Corrige via layout vertical et zones scrollables.
- Generation identique sur toutes plateformes.
  - Corrige via reformatage par plateforme + metadata cross-post.

## Etat base de donnees

- Schema de reference: `supabase-schema.sql`.
- Migrations incrementales: `supabase-migrations/*.sql`.
- Points critiques:
  - Bucket `brands` public, max 2MB, policies CRUD par dossier user.
  - `scheduled_posts` avec statuts `draft|pending_approval|approved|scheduled|publishing|published|failed|cancelled`.
  - RLS active sur tables metier.

## Limites connues / dette technique

- `src/llm/providers/amd.provider.ts` est un stub (non connecte a un endpoint reel).
- Peu de tests automatises (pas de suite e2e complete ni tests API systematiques).
- Encodage/texte: quelques labels FR ont des caracteres mal encodes dans certaines pages.
- Les logs applicatifs sont majoritairement `console.*`; pas encore de pipeline observabilite centralise.

## Verification rapide recommandee

1. Lancer `npm install` puis `npm run build`.
2. Appliquer `supabase-schema.sql` puis les migrations de `supabase-migrations/` dans l'ordre.
3. Creer/editer une marque avec:
   - plusieurs niches
   - plusieurs tons
   - upload logo
4. Generer un planning sur 2-3 jours en mode simple.
5. Approuver des posts dans calendrier.
6. Tester `/api/schedule/process-due` (manuel puis mode cron avec `x-cron-secret`).

## Prochaines priorites

1. Implementer le provider AMD (generate + stream) avec gestion d'erreurs/retries.
2. Ajouter tests API critiques (`upload`, `schedule/generate`, `schedule/process-due`).
3. Uniformiser l'encodage FR et finaliser microcopy UI.
4. Ajouter monitoring (logs structures + traces + alertes de publication en echec).
