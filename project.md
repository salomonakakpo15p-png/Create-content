````md
# TakaContent AI — Technical Specification (Hackathon AMD)

## 1. Vision du produit

TakaContent AI est une plateforme SaaS d’**automatisation intelligente de contenu multi-réseaux sociaux** basée sur des **agents IA collaboratifs**.

Le système permet à un utilisateur (créateur, entreprise ou personal brand) de :

- Définir une identité de contenu (Brand)
- Gérer plusieurs niches éditoriales
- Générer automatiquement du contenu contextualisé
- Valider les publications via un système human-in-the-loop
- Publier sur plusieurs plateformes sociales
- Analyser les performances

---

## 2. Problème résolu

Aujourd’hui :
- Les créateurs et PME manquent de temps pour publier régulièrement
- La création de contenu est fragmentée (idée → rédaction → design → publication)
- Les outils existants sont soit trop simples, soit trop complexes

---

## 3. Solution

Une plateforme unifiée où :

> Une **IA multi-agents** agit comme une équipe complète de marketing digital.

Chaque agent a un rôle précis :
- stratégie
- recherche
- rédaction
- génération visuelle
- validation
- publication
- analyse

---

## 4. Concept clé : "Brand as Identity System"

Une **Brand** n’est pas seulement une entreprise.

C’est une **entité intelligente de contenu**.

### Types de Brand :
- `personal` → personal branding (créateur, freelance)
- `company` → entreprise / startup
- `creator` → multi-niches / influenceur

---

## 5. Multi-Niche System

Chaque Brand peut avoir plusieurs niches :

```json
["ai", "business", "education", "agriculture"]
````

Le système IA choisit dynamiquement la niche selon :

* stratégie éditoriale
* historique de performance
* fréquence de publication
* tendances externes

---

## 6. Architecture globale

```text
Frontend (Next.js)
        ↓
API Layer (Next.js / Server Actions)
        ↓
Orchestrateur d'agents (LangGraph)
        ↓
LLMs (OpenAI / Llama / DeepSeek sur AMD GPU)
        ↓
Supabase (DB + Auth + Storage)
        ↓
Services externes
    - Telegram Bot API
    - Email (Resend)
    - Social APIs (LinkedIn, X, etc.)
```

---

## 7. Architecture des agents IA

### Pipeline principal

```text
[1] Strategy Agent
        ↓
[2] Research Agent
        ↓
[3] Content Generation Agent
        ↓
[4] Visual Generation Agent (optionnel)
        ↓
[5] Quality Control Agent
        ↓
[6] Human Approval Layer (Telegram / Web)
        ↓
[7] Publishing Agent
        ↓
[8] Analytics Agent
```

---

## 8. Description des agents

### 8.1 Strategy Agent

* Analyse la Brand
* Choisit une niche pertinente
* Définit le type de contenu

### 8.2 Research Agent

* Récupère tendances et sujets récents
* Analyse contenus performants

### 8.3 Content Generation Agent

* Génère le post selon :

  * niche
  * tone
  * audience
* Produit plusieurs variantes

### 8.4 Visual Agent (optionnel)

* Génère image / bannière / illustration

### 8.5 Quality Control Agent

* Vérifie :

  * cohérence
  * ton
  * longueur
  * conformité

### 8.6 Human Approval Layer

* Envoi du contenu à l’utilisateur :

  * Telegram (principal)
  * Email (backup)
* Actions :

  * Approve
  * Edit
  * Reject

### 8.7 Publishing Agent

* Publie sur :

  * Telegram
  * LinkedIn
  * X (Twitter)
  * Facebook
  * Instagram (future)

### 8.8 Analytics Agent

* Analyse performance :

  * engagement
  * reach
  * clics
* Optimise les futurs contenus

---

## 9. Human-in-the-loop System

Aucun contenu n’est publié automatiquement sans validation initiale.

Flow :

```text
AI Draft → User Review → Approval → Publication
```

---

## 10. Backend Data Model (Supabase)

### 10.1 users

```sql
id uuid
email text
created_at timestamp
```

### 10.2 brands

```sql
id uuid
user_id uuid
name text
type text
description text
tone text
niches jsonb
audience text
platforms jsonb
created_at timestamp
```

### 10.3 posts

```sql
id uuid
brand_id uuid
niche text
content text
status text (draft | pending | approved | published | rejected)
created_at timestamp
published_at timestamp
```

### 10.4 channels

```sql
id uuid
brand_id uuid
type text (telegram, linkedin, etc.)
token text
```

### 10.5 analytics

```sql
id uuid
post_id uuid
platform text
views int
likes int
comments int
shares int
created_at timestamp
```

---

## 11. Frontend Architecture (Next.js)

### Pages

* `/` → Landing
* `/dashboard` → Overview brands
* `/brand/[id]` → Brand management
* `/brand/[id]/generate` → Content generation
* `/post/[id]` → Approval interface
* `/settings` → Integrations

### UI Components

* Brand Card
* Post Preview Card
* Approval Panel
* Analytics Dashboard
* Channel Connector

---

## 12. Telegram Approval System

Bot interaction:

```text
📢 New Post Ready

Brand: TakaCode
Niche: AI

Content:
"Learn how AI agents are changing the world..."

[Approve] [Edit] [Reject]
```

---

## 13. Tech Stack

### Frontend

* Next.js 15
* TypeScript
* TailwindCSS
* shadcn/ui

### Backend

* Next.js API routes
* Supabase

### AI Layer

* LangGraph (agent orchestration)
* OpenAI / Gemini (MVP)
* Llama / DeepSeek (AMD GPU hackathon)

### Messaging

* Telegram Bot API
* Email (Resend)

### Infrastructure

* AMD MI300X GPU Cloud (hackathon requirement)

---

## 14. AMD Hackathon Alignment

This project leverages AMD infrastructure by:

* Running LLM inference on AMD GPU cloud
* Executing multi-agent workloads in parallel
* Supporting open-source models (Llama, DeepSeek, Qwen)

---

## 15. Core Innovation

The key innovation is:

> A multi-agent content operating system for personal brands and SMEs.

Not just content generation — but a full autonomous workflow system with:

* strategy intelligence
* content production pipeline
* human validation loop
* multi-platform distribution
* feedback learning system

---

## 16. MVP Scope (Hackathon Version)

### Must-have:

* Brand creation
* Content generation agent
* Telegram approval system
* Basic publishing (Telegram or 1 social network)

### Nice-to-have:

* Multi-niche system
* Analytics
* Visual generation
* Multi-platform posting

---

## 17. Long-term Vision

TakaContent AI evolves into:

> An autonomous AI marketing department for every individual and business.

Where each user has:

* their own AI marketing team
* running 24/7
* optimized by real performance data

---

```
```
