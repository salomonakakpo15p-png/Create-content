# Content Factory

Application Next.js + Supabase de génération, planification, validation et
publication automatique de contenu multi-réseaux (LinkedIn, X/Twitter, Facebook,
Instagram, Telegram) via un pipeline d'agents IA.

## Documentation

| Document | Pour qui |
|---|---|
| [docs/GUIDE_UTILISATEUR.md](docs/GUIDE_UTILISATEUR.md) | Utilisateurs : configurer une marque, connecter les canaux, générer et valider le contenu. |
| [docs/GUIDE_DEVELOPPEUR.md](docs/GUIDE_DEVELOPPEUR.md) | Développeurs / stagiaires : architecture, APIs, conventions, git, tests, déploiement. |
| [docs/AVANCEMENT_PROJET.md](docs/AVANCEMENT_PROJET.md) | Journal d'avancement (historique par boucle). |

## Démarrage rapide

```bash
npm install
cp .env.example .env.local      # puis renseigner les variables
# Appliquer supabase-schema.sql puis supabase-migrations/*.sql dans Supabase
npm run dev                     # http://localhost:3000
```

Scripts : `npm run dev` · `npm run build` · `npm run lint` · `npm test`.

Toutes les variables d'environnement sont documentées dans
[`.env.example`](.env.example) et lues de façon centralisée via
`src/lib/config.ts`.

## Le flux en bref

Planification (idées) → le jour J le cron rédige le texte et l'envoie **pour
validation** (Telegram + email) → l'utilisateur valide / refuse / modifie /
publie lui-même → publication automatique des posts approuvés à l'heure prévue.

Détails et schéma complet : [docs/GUIDE_DEVELOPPEUR.md](docs/GUIDE_DEVELOPPEUR.md).
