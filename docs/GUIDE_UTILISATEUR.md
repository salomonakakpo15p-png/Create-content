# Guide utilisateur — Content Factory

Content Factory génère, planifie, fait valider et publie automatiquement du
contenu pour vos réseaux sociaux (LinkedIn, X/Twitter, Facebook, Instagram,
Telegram) à partir du profil de votre marque.

Ce guide s'adresse à l'utilisateur final. Pour l'installation et le code, voir
[GUIDE_DEVELOPPEUR.md](GUIDE_DEVELOPPEUR.md).

---

## 1. Le principe en une minute

1. Vous décrivez votre **marque** (description, niches, ton, audience).
2. Vous connectez vos **canaux** : un canal de *validation* (Telegram et/ou
   email) et un ou plusieurs canaux de *publication*.
3. Vous générez un **planning éditorial** (idées de posts réparties dans le
   temps).
4. **Le jour de la publication**, le système rédige le texte final et vous
   l'envoie **pour validation** (Telegram + email).
5. Vous **validez, refusez, modifiez** ou choisissez de **publier vous-même**.
6. Une fois validé, le post est **publié automatiquement** à l'heure prévue.

> Rien n'est jamais publié sans votre validation.

---

## 2. Créer et configurer votre marque

Depuis le tableau de bord : **Nouvelle marque**.

| Champ | À quoi ça sert |
|---|---|
| **Nom** | Le nom de la marque / personne. |
| **Description** | **Le plus important.** C'est la seule source de faits que l'IA utilise. Décrivez votre activité, vos produits réels, votre positionnement. |
| **Niches** | Thématiques éditoriales (ex. IA, agritech, marketing). |
| **Tons** | Un ou plusieurs tons (professionnel, amical, éducatif, audacieux). |
| **Audience** | À qui vous parlez. |
| **Plateformes** | Réseaux ciblés par défaut. |

> ⚠️ L'IA ne doit **jamais inventer** de faits (lancements, chiffres,
> partenariats). Si votre description est vague, elle produira du contenu de
> valeur générique (conseils, retours d'expérience) plutôt que des annonces.
> Plus la description est précise, meilleur est le contenu.

---

## 3. Connecter vos canaux

Menu de la marque → **Canaux**. Chaque canal a un **usage** :

- **Validation** (Telegram uniquement) : reçoit les posts à valider, avec les
  boutons Valider / Refuser / Modifier / Je publie moi-même.
- **Publication** : diffuse les posts validés.
- **Les deux** : un même canal Telegram sert à la fois de validation et de
  publication.

### Configurer Telegram (validation)

1. Dans Telegram, ouvrez **@BotFather**, envoyez `/newbot`, choisissez un nom
   et un identifiant finissant par `bot`. BotFather vous donne un **token**
   (`123456789:AA...`).
2. Récupérez votre **chat_id** : envoyez un message à votre bot, puis ouvrez
   `https://api.telegram.org/bot<VOTRE_TOKEN>/getUpdates` — le nombre dans
   `chat.id` est votre identifiant. (Ou envoyez un message à **@userinfobot**.)
3. Dans la page Canaux : plateforme **Telegram**, collez le **Bot token** et le
   **Chat ID**, choisissez l'usage, enregistrez. Le bouton **Test** envoie un
   message d'essai.

### Configurer l'email (validation)

L'email de validation part automatiquement vers l'adresse de votre compte, si
l'administrateur a activé l'envoi d'emails (voir doc développeur, Resend).
Aucune action de votre part.

### Configurer un réseau de publication

Pour chaque réseau (LinkedIn, X, Facebook, Instagram), il faut un jeton d'accès
obtenu chez la plateforme et l'identifiant du compte/page. Les libellés et liens
vers la documentation officielle sont indiqués dans le formulaire.

---

## 4. Ajouter des sources (recommandé)

Menu **Sources** : ajoutez votre site, blog, flux RSS, chaîne YouTube. Le
système les analyse avant de générer, ce qui **ancre le contenu dans votre
actualité réelle**. Sans sources, l'IA reste sur des thèmes intemporels de votre
niche (elle n'invente pas d'actualités).

---

## 5. Générer un planning

Menu de la marque → **Générer**. Options principales :

| Option | Effet |
|---|---|
| **Interface** | Simple (rapide) ou avancée (créneaux précis). |
| **Période / Fréquence** | Sur combien de jours, à quelle cadence. |
| **Posts par jour** | 1 à 3. |
| **Longueur des posts** | Court / Moyen / Long. S'adapte aux limites de chaque réseau ; sur X, le format long devient un **thread**. |
| **Mode de validation** | Par post, par semaine ou par mois. |
| **Mode de génération** | *À la publication* (recommandé : texte rédigé le jour J) ou *Maintenant* (texte rédigé tout de suite, visible immédiatement). |
| **Ton / Langue** | Reprend les tons de la marque, FR ou EN. |
| **Instructions / Exemples** | Consignes libres et exemples que l'IA imitera. |

Après génération, l'aperçu montre les idées planifiées. Vous pouvez déjà
**modifier** chaque idée (manuellement ou via un prompt IA).

---

## 6. Le flux de validation (le cœur du produit)

Avec le mode **À la publication** (recommandé) :

1. **Le matin du jour de publication** (par défaut ~12 h avant l'heure prévue),
   le système rédige le **texte final** et vous l'envoie sur Telegram **et** par
   email.
2. Le message contient le texte complet, la plateforme, l'heure prévue et
   quatre actions :
   - ✅ **Valider** → le post sera publié automatiquement à l'heure prévue.
   - ❌ **Refuser** → le post ne sera pas publié.
   - ✏️ **Modifier dans l'app** → vous éditez le texte ; la **nouvelle version
     vous est renvoyée** pour re-validation.
   - 📋 **Je publie moi-même** → le post est marqué publié sans publication
     automatique ; vous copiez le texte et le postez où vous voulez.
3. Une fois validé, la publication part toute seule à l'heure prévue.

> Sur un environnement de test local, les liens Telegram ne sont pas cliquables
> (Telegram refuse les adresses `localhost`). En production, ce sont de vrais
> boutons.

---

## 7. Publication : manuelle ou automatique

- **Automatique** : après validation, le système publie à l'heure prévue sur le
  canal de publication correspondant à la plateforme du post.
- **Manuelle** : via le bouton *Je publie moi-même*, ou depuis la page
  **Calendrier** en copiant le texte.

---

## 8. Longueur des posts et threads

- **Court** : ~300-500 caractères (1 tweet sur X).
- **Moyen** : ~600-1200 caractères (thread de 2-3 tweets sur X).
- **Long** : ~1200-2500 caractères (thread de 4-6 tweets sur X).

La longueur est automatiquement plafonnée aux limites de chaque réseau (X 280
caractères/tweet, Instagram 2 200, LinkedIn 3 000, Telegram 4 096). Sur X,
au-delà d'un tweet, le post est publié en **thread** (tweets chaînés numérotés).

---

## 9. Suivre et gérer : la page Calendrier

Menu **Calendrier** : vue mois + liste. Pour chaque post vous voyez le statut
(en attente / approuvé / publié / refusé), et pouvez modifier, refuser,
approuver ou supprimer. Le bouton **Traiter les publications dues** déclenche
manuellement le cycle (utile en test ; en production, un cron automatique le
fait toutes les 10 minutes).

---

## 10. Problèmes fréquents

| Symptôme | Cause / solution |
|---|---|
| Le bot Telegram ne m'écrit pas | Vous devez d'abord lui envoyer un message (Telegram interdit au bot d'écrire en premier). |
| Le post parle d'une actualité que je n'ai pas faite | Précisez la description de la marque et ajoutez des sources ; l'IA n'invente plus d'annonces. |
| Liens Telegram non cliquables | Normal en local (`localhost`). En production ils sont cliquables. |
| Je ne reçois pas d'email | L'envoi d'emails (Resend) doit être activé côté administrateur. |
| Rien ne se publie | Vérifiez qu'un canal de publication actif existe pour la plateforme du post, et que le post est bien *approuvé*. |
