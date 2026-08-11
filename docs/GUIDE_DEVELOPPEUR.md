# Guide développeur — Content Factory

Documentation technique pour les développeurs, stagiaires et collaborateurs qui
travaillent sur le projet. Pour l'usage fonctionnel, voir
[GUIDE_UTILISATEUR.md](GUIDE_UTILISATEUR.md).

---

## 1. Stack technique

| Domaine | Techno |
|---|---|
| Framework | **Next.js 16** (App Router, Turbopack), React 19, TypeScript |
| UI | Tailwind CSS v4, shadcn/ui (Radix), lucide-react, sonner |
| Backend | Next.js Route Handlers + Server Actions |
| Base de données / Auth / Storage | **Supabase** (Postgres, RLS, Auth, Storage) |
| IA | Abstraction maison `src/llm` (Imole, OpenAI, Gemini, Groq, DeepSeek, OpenRouter, SiliconFlow, AMD*) |
| Notifications | Telegram Bot API, Email via **Resend** |
| Tests | **Vitest** |
| Déploiement | **Vercel** (+ Vercel Cron) |

> ⚠️ **Next.js non standard** : ce repo utilise une version récente de Next.js
> dont certaines conventions diffèrent. Avant de modifier du code Next.js, lisez
> la doc locale `node_modules/next/dist/docs/` (voir `AGENTS.md`).

`*` AMD = stub non implémenté (`src/llm/providers/amd.provider.ts`).

---

## 2. Démarrage rapide

```bash
# 1. Dépendances
npm install

# 2. Variables d'environnement : copier et remplir
cp .env.example .env.local

# 3. Base de données : dans le SQL Editor Supabase, appliquer dans l'ordre
#    - supabase-schema.sql
#    - puis chaque fichier supabase-migrations/*.sql (ordre par préfixe date)

# 4. Lancer
npm run dev        # http://localhost:3000
npm run build      # build de production
npm run lint       # ESLint
npm test           # Vitest (tests unitaires)
```

Toutes les variables sont documentées dans **`.env.example`**. La configuration
est lue de façon centralisée dans **`src/lib/config.ts`** (jamais
`process.env.*` dispersé dans le code métier). Les valeurs vides ou commençant
par `REMPLACER` sont traitées comme absentes.

---

## 3. Architecture des dossiers

```
src/
  app/
    (auth)/            Pages login/signup + callback OAuth
    (dashboard)/       Pages protégées (dashboard, brand, schedule, sources...)
    actions/           Server Actions (brand.ts, post.ts)
    api/               Route Handlers (voir §5)
  components/          Composants métier + ui/ (shadcn, ne pas modifier sans raison)
  hooks/               Hooks React
  i18n/                Traductions fr.json / en.json + provider
  lib/
    config.ts          ⭐ Configuration centralisée (env)
    agents/            Pipeline multi-agents (strategy → research → content → quality → visual)
    notifications/     approval-token.ts (HMAC), telegram.ts, email.ts (Resend)
    publishing/        providers.ts (publication par plateforme), format.ts, platform-limits.ts
    text-normalization.ts, types.ts, utils.ts
  llm/                 Abstraction LLM : client, registry, router, providers/
  utils/supabase/      Clients Supabase (client / server / middleware)
  proxy.ts             Garde d'accès (middleware) sur les routes protégées
```

---

## 4. Le flux de contenu (de bout en bout)

C'est le cœur du produit. À comprendre avant toute modification.

```
1. PLANIFICATION  (POST /api/schedule/generate)
   → crée des lignes scheduled_posts au statut `scheduled` (idée seule,
     contenu = "[AUTO_GENERATE] <thème>" en mode "à la publication").
   → notifie le canal de validation : "planning créé".

2. JOUR J          (POST /api/schedule/process-due, appelé par le cron)
   Fenêtre d'anticipation VALIDATION_LEAD_HOURS (défaut 12h) :
   → pour un post `scheduled` bientôt dû : le pipeline IA rédige le texte,
     le reformate selon la plateforme (+ longueur), passe le post en
     `pending_approval`, et envoie le TEXTE COMPLET pour validation
     (Telegram + email) avec liens signés.

3. VALIDATION      (GET /api/approval?token=...)
   Jeton HMAC signé (approve / reject / manual) :
   → approve  : statut `approved`  (publication auto à l'heure prévue)
   → reject   : statut `cancelled`
   → manual   : statut `published` sans publication auto (l'utilisateur poste
                lui-même)
   Après édition d'un post en attente → POST /api/schedule/notify-validation
   renvoie la nouvelle version pour re-validation.

4. PUBLICATION     (POST /api/schedule/process-due, passage suivant du cron)
   → pour un post `approved` dont l'heure est atteinte : publication sur le
     canal de publication de la plateforme, statut `published`, archivage
     dans la table `posts`.
```

Statuts d'un `scheduled_post` :
`scheduled → pending_approval → approved → publishing → published`
(+ `cancelled`, `failed`).

Séparation des canaux (`channels.config.purpose`) :
`publishing` | `validation` | `both`. La publication ignore les canaux
`validation` ; les notifications de validation ciblent le canal Telegram
`validation` (ou `both`). Voir `src/lib/publishing/providers.ts`
(`findChannelForPlatform`, `findValidationChannel`).

---

## 5. Routes API

| Route | Rôle |
|---|---|
| `POST /api/schedule/generate` | Génère un planning (multi-tons, multi-plateformes, longueur). |
| `POST /GET /api/schedule/process-due` | Cœur du cron : rédaction jour J + validation, puis publication. Auth : `x-cron-secret` ou `Authorization: Bearer` (Vercel Cron). |
| `POST /api/schedule/notify-validation` | Renvoie un post modifié pour re-validation. |
| `POST /api/schedule/refine` | Modifie idée/post via prompt IA. |
| `GET /api/approval?token=...` | Valide/refuse/publie-manuellement via lien signé HMAC. |
| `POST /api/generate` | Génération directe via pipeline. |
| `POST /api/generate-description` | Génère une description de marque. |
| `POST /api/publish` | Publication immédiate vers un canal. |
| `POST /api/upload` | Upload logo (bucket Supabase `brands`). |
| `POST /api/channels/test` | Test connectivité d'un canal. |
| `GET /api/usage`, `POST /api/test-provider` | Diagnostics LLM. |

---

## 6. Modèle de données (Supabase)

Tables principales : `brands`, `posts`, `channels`, `scheduled_posts`.
Référence complète : `supabase-schema.sql` + `supabase-migrations/*.sql`.

Points clés :
- `scheduled_posts.metadata.planning` porte le contexte (planId, theme, angle,
  objective, generationMode, language, platforms, crossPostGroupId,
  **postLength**).
- `channels.config` porte `chat_id`/`page_id`/... + `purpose`.
- RLS actif sur les tables métier ; le mode cron utilise la
  `SUPABASE_SERVICE_ROLE_KEY` (client admin).

> Certaines instances n'ont pas toutes les colonnes/tables du schéma de
> référence. En cas d'erreur `PGRST204` (colonne absente), appliquer la
> migration idempotente correspondante (ex.
> `20260712_sync_channels_columns.sql`).

---

## 7. APIs et services externes

| Service | Usage | Auth |
|---|---|---|
| **Supabase** | DB, Auth, Storage | `NEXT_PUBLIC_SUPABASE_URL` + clé publishable (front) / service role (serveur) |
| **Providers LLM** | Génération de contenu | Clé par provider ; fallback par priorité (voir `src/llm/registry.ts`) |
| **Telegram Bot API** | Validation + publication | Bot token (par canal) |
| **Resend** | Emails de validation | `RESEND_API_KEY` (optionnel) |
| **X / LinkedIn / Facebook / Instagram** | Publication | Jeton d'accès stocké par canal |

Chaîne de fallback LLM (par priorité) : Groq → DeepSeek → OpenAI → Gemini →
OpenRouter → SiliconFlow → Imole. Le contenu métier n'appelle que
`ctx.llm.generate()` ; il ne connaît jamais le provider concret.

---

## 8. État du projet

### Fait ✅

- Auth + onboarding + dashboard, CRUD marques (niches, tons, logo, sources).
- Configuration centralisée (`src/lib/config.ts`) + `.env.example`.
- Pipeline multi-agents IA avec ancrage factuel (pas d'invention d'actualités).
- Planning éditorial multi-tons / multi-plateformes.
- Flux de validation jour J : rédaction anticipée → Telegram + email → liens
  signés Valider / Refuser / Modifier / Je publie moi-même.
- Re-validation automatique après modification.
- Séparation canaux validation / publication.
- Longueur configurable par plateforme + **threads X**.
- Publication réelle : Telegram, X (+ thread), LinkedIn, Facebook, Instagram.
- Vercel Cron (`vercel.json`, toutes les 10 min).
- 46 tests unitaires (Vitest).

### Reste à faire / limites connues 🚧

- Provider **AMD** : stub non connecté à un endpoint réel.
- **Tests** : couverture unitaire sur les modules purs uniquement ; pas de tests
  d'intégration API ni e2e automatisés.
- Tables `notifications`, `sources`, `api_providers`, `profiles` absentes de
  certaines instances Supabase (features associées à finaliser).
- Analytics / génération d'images : non implémentés (vision, voir `project.md`).
- Encodage FR et microcopy : quelques finitions UI restantes.
- Observabilité : logs `console.*` uniquement, pas de pipeline centralisé.

---

## 9. Règles techniques

- **TypeScript strict**, composants React fonctionnels, code fortement typé.
- Principes **SOLID / DRY / KISS** ; éviter la sur-ingénierie et les
  fonctionnalités « au cas où ».
- **Réutiliser** avant de créer : vérifier `src/components/ui` et les helpers
  existants avant d'ajouter un composant/variante.
- Toute lecture d'environnement passe par **`src/lib/config.ts`**.
- Pas de secret dans le code ni dans les fichiers versionnés
  (`.env.local` est ignoré).
- Mettre à jour la doc (`README`, `docs/*`) quand le comportement change.
- Les migrations SQL doivent être **idempotentes** (`IF NOT EXISTS`, etc.).

---

## 10. Conventions de nommage

| Élément | Convention | Exemple |
|---|---|---|
| Fichiers composants | `kebab-case.tsx` | `channel-connector.tsx` |
| Fichiers utilitaires/lib | `kebab-case.ts` | `platform-limits.ts` |
| Composants React | `PascalCase` | `ChannelConnector` |
| Fonctions / variables | `camelCase` | `findValidationChannel` |
| Types / interfaces | `PascalCase` | `PublishResult` |
| Constantes | `SCREAMING_SNAKE_CASE` | `THREAD_SEPARATOR` |
| Variables d'env | `SCREAMING_SNAKE_CASE` | `SCHEDULE_CRON_SECRET` |
| Tests | `<module>.test.ts` dans `__tests__/` | `config.test.ts` |
| Branches | `type/description-courte` | `feat/telegram-threads` |

Types de branches : `feat/`, `fix/`, `chore/`, `docs/`, `refactor/`, `test/`.

---

## 11. Git : commit, push, pull request

### Messages de commit — Conventional Commits

```
<type>: <résumé impératif, minuscule>

<corps optionnel : pourquoi, contexte, impacts DB/env>
```

Types : `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `style`, `perf`.

Exemple :
```
feat: add per-platform post length presets and X thread publishing

- new platform-limits module with hard limits and split logic
- generate form: post length selector wired through the pipeline
```

### Workflow

```bash
# 1. Partir à jour de la branche principale
git checkout master && git pull

# 2. Créer une branche dédiée
git checkout -b feat/ma-fonctionnalite

# 3. Committer par sujet cohérent (un commit = une idée)
git add -A
git commit -m "feat: ..."

# 4. Vérifier AVANT de pousser
npm run lint && npm test && npm run build

# 5. Pousser
git push -u origin feat/ma-fonctionnalite

# 6. Ouvrir une Pull Request vers master
```

### Contenu d'une Pull Request

- **Contexte** : le problème résolu.
- **Changements** : ce qui a été modifié.
- **Impacts DB / env** : migrations SQL, nouvelles variables.
- **Plan de test** : manuel (§12) et automatique.
- Ne jamais merger avec le build ou les tests en échec.

---

## 12. Tester

### Tests automatiques (Vitest)

```bash
npm test              # tous les tests
npx vitest            # mode watch
```

Couverture actuelle : modules purs et critiques —
`src/lib/config`, `text-normalization`, `notifications/approval-token`,
`publishing/providers`, `publishing/platform-limits`. Ajoutez un test pour
toute logique pure nouvelle (parsing, calcul, découpage, validation de jeton).

### Tests manuels (parcours à vérifier avant une PR)

1. **Marque** : créer / éditer, upload logo, plusieurs niches et tons.
2. **Canaux** : connecter un Telegram (usage validation), bouton Test OK.
3. **Génération** : générer un planning 2-3 jours, vérifier l'aperçu.
4. **Validation jour J** : insérer un post `scheduled` dû, appeler
   `process-due`, vérifier réception Telegram/email + passage
   `pending_approval`.
5. **Approbation** : ouvrir le lien Valider → statut `approved`.
6. **Publication** : rappeler `process-due` → post publié sur Telegram, statut
   `published`, ligne créée dans `posts`.
7. **Édition → re-validation** : modifier un post en attente, vérifier le renvoi.

Déclencher le cron manuellement (dev) :
```bash
curl -X POST http://localhost:3000/api/schedule/process-due \
  -H "x-cron-secret: <SCHEDULE_CRON_SECRET>"
```

> En local, le serveur dev Next peut changer de port et s'arrêter entre les
> sessions ; les liens de validation qui embarquent l'URL locale deviennent
> alors caduques. En production, définir `NEXT_PUBLIC_APP_URL`.

---

## 13. Déploiement (Vercel)

1. `git push` de la branche → déploiement (preview pour une branche, production
   pour `master`).
2. **Variables d'environnement Vercel** : celles de `.env.local`
   (Supabase ×3, clés IA, `SCHEDULE_CRON_SECRET`) **plus** :
   - `CRON_SECRET` = **même valeur** que `SCHEDULE_CRON_SECRET` (Vercel Cron
     s'authentifie avec).
   - `NEXT_PUBLIC_APP_URL` = URL publique (liens de validation cliquables).
   - `RESEND_API_KEY` (+ `RESEND_FROM_EMAIL` vérifié) pour l'email — optionnel.
   - `VALIDATION_LEAD_HOURS` si autre que 12.
3. **Cron** : déjà déclaré dans `vercel.json` (`/api/schedule/process-due`
   toutes les 10 minutes).
4. **Migrations** : appliquer les `supabase-migrations/*.sql` non encore joués
   dans le SQL Editor Supabase.

---

## 14. Débogage

Tags de logs présents dans le code (rechercher dans les logs serveur) :
`[Schedule]`, `[ProcessDue]`, `[NotifyValidation]`, `[LLM]`, `[upload-logo]`,
`[createBrand]`, `[updateBrand]`.

- **Échec upload logo** : vérifier le bucket `brands`, les policies
  `storage.objects`, la présence de `SUPABASE_SERVICE_ROLE_KEY`.
- **Échec publication** : vérifier qu'un canal *actif* de publication existe
  pour la plateforme, et le jeton d'accès.
- **`PGRST204` colonne absente** : jouer la migration de synchronisation
  correspondante.
- **Rien n'est traité par `process-due`** : vérifier statut (`scheduled`/
  `approved`), `scheduled_at`, et la fenêtre `VALIDATION_LEAD_HOURS`.
```
